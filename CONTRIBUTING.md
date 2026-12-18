# Contributing to Aster

**English** · [简体中文](CONTRIBUTING_zh.md)

Thanks for helping improve Aster. This guide covers setting up a development environment, the checks a change must pass, and how to build installers.

- [Development setup](#development-setup)
- [Tests and lint](#tests-and-lint)
- [DeepSeek Harness runtime](#deepseek-harness-runtime)
- [Packaging](#packaging)
- [Mobile clients (iOS & Android)](#mobile-clients-ios--android)
- [Project map](#project-map)
- [Submitting changes](#submitting-changes)

## Development setup

Requirements:

- Node.js `>=24.15.0 <25`
- npm `>=11.17.0 <12` (older versions: `npm install -g npm@11.17.0`)
- Git, `tar` and the current stable Rust toolchain with Cargo (edition 2024).
- macOS builds require Xcode and the macOS SDK.
- Windows x64 builds use MSVC C++ Build Tools and the Windows SDK. Install WebView2 Runtime for the desktop UI.
- Linux x64 builds use GTK 3, WebKitGTK 4.1 and the X11 libraries. The [CI workflow](.github/workflows/ci.yml) lists the Ubuntu development packages.

`better-sqlite3@13.0.3` includes prebuilt N-API binaries. Recheck `allowScripts` in `package.json` when upgrading it.

```bash
npm install
```

Build the pinned DSH runtime for your host and start the GPUI Kit host.

```bash
npm run dev:dsh
```

Use the prepared runtime for daily development.

```bash
npm run dev
```

The renderer dev server runs at `http://localhost:5175`.

## Tests and lint

```bash
# Check TypeScript and build the UI, Node service, preload scripts and Rust release binary
npm run build

# Type-check and compile src/main with tsc
npm run compile:desktop

# Check and test the Rust host
cargo check --locked --manifest-path native/Cargo.toml
cargo test --locked --manifest-path native/Cargo.toml

# Type-check renderer, common, and shared code only; writes no files
npx tsc

# Official Vitest entry used by CI
npm test

# Run only the test files whose name matches
npm test -- logger

# Full ESLint across src; may expose existing legacy debt
npm run lint

# The lint CI runs, on the TypeScript files you touched
npx eslint --ext ts,tsx --report-unused-disable-directives --max-warnings 0 --no-warn-ignored <files>
```

CI lints only the TypeScript files a pull request changes. Leave every file you touch free of ESLint errors and warnings under that command, and add colocated `*.test.ts` Vitest tests for new logic where practical.

- `npm run build` includes `npm run compile:desktop`. For a focused check of service or IPC changes, run `npm run compile:desktop` and the relevant Vitest tests. Check native interactions in `npm run dev`.
- Import order is an error-level lint rule; `eslint --fix` repairs it.
- Vitest runs in a Node environment and collects only `*.test.ts` files. There is no DOM, so test renderer logic as plain functions rather than rendered components.
- Do not run `npm run format` or Prettier on existing files. Most of the tree has never been formatted with it, so it rewrites whole files.

## DeepSeek Harness runtime

`package.json` pins the `@deepseek-ai/dsh` and pnpm versions in `dsh`.
The build fetches the published npm package (no sibling source checkout required),
installs the target's production dependencies, bundles the pinned pnpm, applies
`scripts/dsh-patches/<dsh.version>/`, prunes heavy redundant native packages
(`libreoffice-kit-*`, `sherpa-onnx-*`) that Aster replaces natively, and
prepares `vendor/dsh-runtime/current` for development. Set `DSH_NPM_REGISTRY`
to use a different npm registry or `DSH_FORCE_BUILD=1` to force a rebuild.

The runtime includes the pinned pnpm at `package-manager/pnpm`. The app
launcher passes this copy to `runCli({ packageManager })` for DSH plugin
installs. On Windows it also adds `resources/mingit/cmd` to the plugin
installer's `PATH` when bundled Git is available. Run
`npm run setup:mingit -- --required` before `dsh:e2e` on Windows to exercise
Git-sourced plugin installation without system Git.

Run these checks after changing the runtime or its patches.

```bash
# Build and activate the current-platform runtime
npm run dsh:runtime:host

# Boot the runtime and verify its web and RPC interfaces
npm run dsh:runtime:verify

# Check pruned packages, disabled telemetry guards, bundle mounting, and live RPC
npm run dsh:upgrade-check

# Check embedded Node.js hosts, authenticated RPC, and profile isolation
npm run dsh:e2e
```

<details>
<summary>Update the bundled DSH version</summary>

1. Bump `dsh.version` in `package.json`. Keep `dsh.pnpm` on the major version
   specified by upstream's `packageManager` field.
2. Carry forward the patches still needed into `scripts/dsh-patches/<new-version>/`.
   The build looks up patches by version and treats a missing directory as
   an empty patch set. Update the patch targets and `PATCH_SENTINELS` in
   `scripts/build-dsh-runtime.cjs` as needed.
3. Build the runtime on a host matching each installer target and run the
   runtime checks above. Build the installer to pick up the new runtime.

</details>

<details>
<summary>Publish a standalone runtime archive</summary>

The archive tooling maintains `dsh.runtimes` in `package.json`. Build the
archive on a host that matches its target platform and architecture.

```bash
# Build and pack for the target, for example Apple Silicon
npm run dsh:runtime:mac-arm64
npm run dsh:runtime:pack mac-arm64

# After uploading the tarball from vendor/dsh-dist, record and verify its URL
npm run dsh:runtime:url mac-arm64 "https://cdn.example.com/<uploaded>"
npm run dsh:runtime:verify-urls mac-arm64
```

`dsh:runtime:url` takes the digest and size from the generated manifest
and writes them with the URL into the selected target's descriptor.

</details>

## Packaging

Build on the target OS and architecture. Windows installers require NSIS 3 with `makensis.exe` in its default installation directory or on `PATH`.

```bash
npm ci
npx rimraf dist dist-desktop

# Choose one target. Output goes to release/.
npm run dist:mac:arm64      # Apple Silicon (.dmg)
npm run dist:mac:x64        # Intel Mac (.dmg)
npm run dist:win            # Windows x64 (.exe)
npm run dist:linux          # Linux x64 (.tar.gz)
```

`npm run pack` prepares the host DSH runtime, runs `dsh:upgrade-check`, builds the app and skills, and stages the Rust executable with Node.js 24, production dependencies, `dist/`, `dist-desktop/`, `dsh-runtime/`, `dsh-bundles/` and `SKILLs/`. `npm run dist` also creates the host archive or installer. Set `DSH_FORCE_BUILD=1` to rebuild cached runtime files.

On macOS, the resources live under `Contents/Resources/`. Local builds use an ad hoc signature. Set `CSC_NAME` to a signing identity and `ASTER_NOTARY_PROFILE` to a `notarytool` keychain profile to sign and notarize the app.

On Windows, packaging builds `selection-hook` and prepares embedded Python. `scripts/windows-installer.cjs` runs installer contract tests before invoking NSIS. The web installer verifies the downloaded archive with SHA-256 before extraction.

Windows channel and web-installer builds wrap the same `dist:win` chain:

```bash
# Full installer for a distribution channel
npm run dist:win:channel -- --keyfrom <channel> [--silent]

# Web installer: a small stub that downloads the package from your CDN
npm run dist:win:web -- --keyfrom <channel> [--silent] [--pkg-base-url <cdn-dir> | --pkg-url <package-url>]
```

Offline or private-source packaging can use:

- `ASTER_PORTABLE_PYTHON_ARCHIVE`
- `ASTER_PORTABLE_PYTHON_URL`
- `ASTER_WINDOWS_EMBED_PYTHON_VERSION`
- `ASTER_WINDOWS_EMBED_PYTHON_URL`
- `ASTER_WINDOWS_GET_PIP_URL`
- `ASTER_WINDOWS_PIP_PYZ_URL`
- `ASTER_PORTABLE_GIT_ARCHIVE`
- `ASTER_PORTABLE_GIT_URL`

## Mobile clients (iOS & Android)

Aster's native mobile companion apps live under `apps/ios/` (Swift / SwiftUI) and `apps/android/` (Kotlin / Jetpack Compose). Both default to public open-source builds with telemetry disabled and private auth cleanly decoupled.

### iOS (`apps/ios`)

- Requires Xcode with iOS 27.1+ SDK (verified on Xcode 27.2; deployment target iOS 15.0+), Ruby, and Bundler (`1.17.2` / CocoaPods `1.12.1`).
- Install public dependencies and open the workspace (never `.xcodeproj` directly):
  ```bash
  cd apps/ios
  bundle install --path vendor/bundle
  ASTER_BUILD=public bundle exec pod install --deployment
  open Aster.xcworkspace
  ```
- Before submitting changes, run the iOS unit tests, validate localization keys (`ruby scripts/validate_localizations.rb`), and run the open-source audit (`./scripts/audit_open_source.sh`).
- Full details: [`apps/ios/README.md`](apps/ios/README.md), [`apps/ios/AGENTS.md`](apps/ios/AGENTS.md), and [`apps/ios/docs/remote-control.md`](apps/ios/docs/remote-control.md).

### Android (`apps/android`)

- Requires Android Studio, JDK 17 or 21, and Android SDK Platform 36 (minimum target Android 7.0 / API 24).
- Build the public debug APK and run unit tests:
  ```bash
  cd apps/android
  ./gradlew -Paster.build=public :app:assembleDebug :app:testDebugUnitTest
  ```
- Before submitting changes, run the relevant tests and `./scripts/audit_open_source.sh` (the repository Husky pre-commit hook also runs `./scripts/audit_staged_open_source.sh` on staged Android files).
- Full details: [`apps/android/README.md`](apps/android/README.md).

## Project map

| Path | Purpose |
| --- | --- |
| `native/src/` | GPUI Kit windows, WebView setup, native controls and Node.js subprocess |
| `src/main/desktop/` | Rust transport, window state and IPC routing for the Node.js service |
| `src/main/main.ts` | Desktop service lifecycle, IPC registration, auth, logging, runtime startup, and service wiring |
| `src/main/ipcHandlers/` | IPC handlers grouped by domain; new handlers go here rather than in `main.ts` |
| `src/main/libs/dsh/dshBootstrap.ts` | DSH startup, settings sync, and app service wiring |
| `src/main/libs/dsh/dshHostManager.ts` | Bundled DSH process, app-owned profile, and host status |
| `src/main/libs/agentEngine/dshRuntimeAdapter.ts` | Adapts DSH sessions, turns, and events to Cowork |
| `src/main/migration/legacyOpenClawMigrator.ts` | Imports legacy OpenClaw data into Aster's DSH layout |
| `src/main/coworkStore.ts` | Cowork sessions, messages, config, agents, memory metadata, and SQLite CRUD |
| `src/main/skills/skillManager.ts` | Skill sync, install/upgrade, security scan, and enable state |
| `src/main/office/` | In-place Word, Excel, and PowerPoint editors: file store, agent tool bridge, and MCP servers |
| `src/main/remote/` | Desktop-side mobile remote control, live projection workers, security journal, and artifact delivery |
| `src/main/ipcHandlers/dshHost/` | DSH status and plugin operations exposed over IPC |
| `src/renderer/components/cowork/` | Main Cowork UI, prompt input, session detail, permissions, thinking/tool display, media, and voice input |
| `src/renderer/components/artifacts/` | Artifact panel, previews, and renderers |
| `src/renderer/components/agent/` | Agent creation and settings UI |
| `src/renderer/components/remote/` | Mobile remote-control popover, QR pairing, device management, and cloud sync UI |
| `src/renderer/components/skills/` | Skill management UI |
| `src/renderer/components/mcp/` | MCP server management UI |
| `src/renderer/components/scheduledTasks/` | Scheduled task list, form, detail, run history, and templates |
| `src/renderer/components/dsh/` | DSH plugin & ecosystem management UI |
| `src/renderer/services/i18n.ts` | Renderer i18n dictionary and `t()` helper |
| `src/shared/` | Constants and types shared by the main and renderer processes |
| `src/common/` | Small pure helpers compiled into both processes |
| `src/scheduledTask/` | Scheduled task model, policies, and migration helpers |
| `src/main/scheduledTask/` | SQLite scheduler, DSH turn execution, and result delivery |
| `apps/ios/` | Native iOS companion app (Swift / SwiftUI / SQLite `RemoteStore` / `LoginProviding` boundary) |
| `apps/android/` | Native Android companion app (Kotlin / Jetpack Compose / Material 3 / `auth-api` & `auth-public`) |
| `SKILLs/` | Bundled Aster skills |
| `dsh-bundles/` | Bundled Aster host tools and IM channel drivers for DSH |
| `scripts/` | Runtime build, patch, and packaging scripts |
| `specs/` | Design docs per feature, refactor, and bugfix, written in Chinese |
| `tests/` | Packaging, runtime, and integration tests |

[`AGENTS.md`](AGENTS.md) has the conventions coding agents follow in this repository. Deeper maps live beside the code: [`src/main/AGENTS.md`](src/main/AGENTS.md) covers the main process, IPC, SQLite tables, and data and log locations; [`src/renderer/AGENTS.md`](src/renderer/AGENTS.md) covers the renderer, artifacts, and the i18n dictionary; [`scripts/AGENTS.md`](scripts/AGENTS.md) covers runtime builds, patch mechanisms, and packaging; [`apps/ios/AGENTS.md`](apps/ios/AGENTS.md) covers iOS open-source boundaries, iOS 15+ compatibility, and UI conventions.

## Submitting changes

- Branch from the active `release/<date>` branch (the newest one on the remote), with a name like `feat/...` or `fix/...`, and open the pull request against that branch, not `main`. Release branches are merged into `main` when they ship. When no release branch is in progress, because the newest one has shipped and been merged into `main`, branch from `main` and open the pull request against it.
- Write commit messages in English following [Conventional Commits](https://www.conventionalcommits.org/), for example `fix(sqlite): prevent duplicate session insert on retry`. The `commit-msg` hook runs commitlint: keep the header and every body line within 100 characters, and start the subject in lowercase.
- Put bundled libraries in `devDependencies` (`npm install -D`). Reserve `dependencies` for modules resolved at runtime. Check `scripts/build-desktop.cjs` and `scripts/package-desktop.cjs` when changing native or external modules.
- Don't hardcode user-visible strings. Use `t('key')` and add both `zh` and `en` translations.
- Use shared `as const` objects instead of bare string literals for IPC channel names, statuses, and other discriminants.
- Put new IPC handlers in `src/main/ipcHandlers/<domain>/` rather than `main.ts`. [`src/main/AGENTS.md`](src/main/AGENTS.md) lists the steps.
- Keep changes focused. Avoid drive-by refactors and formatting churn in large legacy files.
- Fill in the pull request template: a short summary, the linked issue, screenshots for UI changes, and notes on desktop-specific changes such as IPC, storage, runtime, or windowing.
