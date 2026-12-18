# Scripts

Guidance for `scripts/`: runtime builds, patches, and packaging. Repository-wide
rules, including the DSH patch policy, are in the root `AGENTS.md`.

Most files here are CommonJS Node scripts (`.cjs`). ESLint ignores this
directory. Tests for these scripts live in `tests/*.test.ts` and run under
`npm test`.

## DSH Runtime Build

`npm run dsh:runtime:host` builds and selects the runtime for the current
platform (`mac-arm64`, `mac-x64`, `win-x64`, or `linux-x64`).
`build-dsh-runtime.cjs` fetches the published npm package pinned in
`package.json` under `dsh` (no sibling source checkout needed), installs
target-scoped production dependencies and bundled `pnpm`
(`package-manager/pnpm`), applies versioned patches, and prunes redundant
heavy native packages (`libreoffice-kit-*`, `sherpa-onnx-*`) that Aster
replaces natively. `sync-dsh-runtime-current.cjs` makes the build available at
`vendor/dsh-runtime/current`.

Outputs live under `vendor/dsh-runtime/<target>/` and are reused automatically
when target, pinned versions, and patch hashes match. Set `DSH_NPM_REGISTRY`
to use a different npm registry or `DSH_FORCE_BUILD=1` to rebuild.

## Patch Mechanisms

- `scripts/dsh-patches/<dsh.version>/`: patches to the published DSH runtime.
  The build treats a missing version directory as an empty patch set.
  Review the patch set and the `PATCH_SENTINELS` in `build-dsh-runtime.cjs`
  when bumping `dsh.version`.
- `patches/*.patch` at the repository root: `patch-package` patches to app
  npm dependencies, applied by `postinstall`.

## Runtime Checks

```bash
npm run dsh:runtime:verify   # boot DSH via Node.js 24 and check web/RPC interfaces
npm run dsh:upgrade-check    # verify pruned packages, disabled telemetry guards, bundles, and RPC
npm run dsh:e2e              # check embedded Node.js hosts, auth RPC, and profile isolation
```

See [DeepSeek Harness runtime](../CONTRIBUTING.md#deepseek-harness-runtime)
for DSH version updates and standalone runtime archives (`dsh:runtime:pack`,
`dsh:runtime:url`, `dsh:runtime:verify-urls`).

## Packaging

```bash
npm run pack                 # stage the application for the current host
npm run dist                 # package and archive the application
npm run dist:mac:arm64       # Apple Silicon (.dmg)
npm run dist:mac:x64         # Intel Mac (.dmg)
npm run dist:win             # Windows x64 full offline NSIS installer (.exe)
npm run dist:linux           # Linux x64 (.tar.gz)
npm run dist:win:channel -- --keyfrom <channel> [--silent]
npm run dist:win:web -- --keyfrom <channel> [--silent] [--pkg-base-url <cdn-dir> | --pkg-url <package-url>]
```

- Match the build host to the target OS and architecture. Use current stable
  Rust and Cargo, Node.js 24 and the platform development packages listed in
  [Development setup](../CONTRIBUTING.md#development-setup).
- `pack` prepares the host DSH runtime, runs `dsh:upgrade-check`, builds the
  app and skills and invokes `package-desktop.cjs`. It stages the GPUI Kit
  executable, Node.js, production dependencies, UI, service, DSH and skills,
  then validates worker files and native modules before publishing the result.
- The resource root is `Contents/Resources/` on macOS and `resources/` on
  Windows and Linux. Check `native/src/host.rs` when changing that layout.
- macOS uses `codesign` and `hdiutil`. Set `CSC_NAME` for a signing identity
  and `ASTER_NOTARY_PROFILE` for the `notarytool` keychain profile.
- Windows requires NSIS 3. Packaging builds `selection-hook` and prepares
  embedded Python. `windows-installer.cjs` runs the installer contract tests
  before compiling the setup and optional web bootstrap. `npm run setup:mingit`
  prepares portable Git. Pass `-- --required` before `dsh:e2e` on Windows to
  test Git-sourced plugin installs without system Git.
- Offline/private-mirror packaging env vars (`ASTER_PORTABLE_PYTHON_*`,
  `ASTER_WINDOWS_EMBED_PYTHON_*`, `ASTER_WINDOWS_GET_PIP_URL`,
  `ASTER_WINDOWS_PIP_PYZ_URL`, `ASTER_PORTABLE_GIT_*`) are listed in
  [Packaging](../CONTRIBUTING.md#packaging).
