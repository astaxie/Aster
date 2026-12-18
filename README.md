<div align="center">

<img src="public/logo.png" alt="Aster" width="96" />

# Aster

**Low CPU and memory use · Handpicked skills · A 24/7 desktop assistant**

Give Aster a sales spreadsheet, ask which store contributed most to growth, turn the findings into slides and schedule a report draft for every Friday.

On the same Mac with the same prompt, Aster used **80.7% less CPU on average** and **31.1% less peak memory** than WorkBuddy in the first 10 seconds. The full answer appeared in **1.40 seconds**, an **82.0%** shorter wait.

[Compare performance](#macos-performance-and-resource-usage) · [Try handpicked skills](#handpicked-skills) · [Schedule a task](#scheduled-tasks)

**English** · [简体中文](README_zh.md)

</div>

![Aster home with four ready-to-use skills and shortcuts to schedule morning briefs and weekly reports](docs/res/screenshots/aster-home-en.png)

## macOS performance and resource usage

Aster led WorkBuddy on all nine metrics in this test. Across all three apps, Aster ranked first on five measures. It opened the main window, showed the input box and answered the question fastest. It also had the lowest average CPU usage in the first 10 seconds after sending and the smallest app bundle by file size.

| Metric | Aster | Youdao LobsterAI | WorkBuddy | Aster vs. WorkBuddy |
| --- | ---: | ---: | ---: | ---: |
| Launch to main window | **1.16 s** | 1.95 s | 1.39 s | 16.2% lower |
| Launch to unobstructed input box | **1.60 s** | 3.23 s | 2.72 s | 41.1% lower |
| Send to complete answer | **1.40 s** | 2.02 s | 7.77 s | **82.0% lower** |
| Average CPU in the first 10 s | **20.57%** | 26.34% | 106.56% | **80.7% lower** |
| Peak memory in the first 10 s | 1,331.32 MiB | **1,173.13 MiB** | 1,932.93 MiB | **31.1% lower** |
| Average CPU, 8–23 s after input box appears | 7.50% | **3.71%** | 18.78% | 60.1% lower |
| Average memory, 8–23 s after input box appears | 993.77 MiB | **819.98 MiB** | 1,194.03 MiB | 16.8% lower |
| App bundle file size | **738.38 MiB** | 792.41 MiB | 1,018.59 MiB | 27.5% lower |
| App bundle disk allocation | 816.89 MiB | **802.69 MiB** | 1,031.55 MiB | 20.8% lower |

Compared with Youdao LobsterAI, Aster opened its main window **0.79 s earlier**, delivered the answer **0.62 s sooner** and averaged **21.9% less CPU** in the first 10 seconds after sending. Aster’s bundle files were **54.03 MiB smaller** in total. The file system allocated **14.20 MiB more disk space** to Aster. LobsterAI used the least CPU and memory during the early startup sample and had the lowest peak memory after sending.

We tested all three apps on one Mac with an M5 Pro, 48 GB of memory and macOS 27.0.1. Timings and resource usage are medians of three runs. Bold values mark the lowest result in each row. Each app used its configured model, so answer times include network and model latency.

<details>
<summary>Test conditions and measurement methods</summary>

- **Versions and question.** On December 18, 2026, we tested Aster 2026.12.11, Youdao LobsterAI 2026.12.17 and WorkBuddy 5.13.1. In a new task, we asked each app for the percentage increase from 1,200 to 1,500 units, requesting only the percentage. All nine valid replies were 25%. Aster and LobsterAI displayed `deepseek-flash` in their replies. WorkBuddy displayed Hy4 flash.
- **Startup and response.** We rotated the launch order and restarted each app with system caches intact. Input time includes dismissing a promotional pop-up in every LobsterAI run. We checked the screen about every 125 ms from sending until the full answer appeared.
- **CPU and memory.** We sampled the untouched app from 8 to 23 seconds after its input box appeared. Background services can still be starting during this interval. The 10-second window starts at submission and includes time after the answer appears. We sampled each app’s macOS resource coalition, including helpers, about every 200 ms. One fully occupied logical core counts as 100% CPU. Memory is the sum of physical footprints.
- **Storage.** We measured the .app bundle alone, counting each regular file once and measuring allocated disk space with `du -sk`. Aster contained 30,435 regular files and LobsterAI contained 4,245. File system blocks allocated to small files help explain the difference between file size and disk usage. Differences and percentages use unrounded figures.

</details>

## Multitasking on an everyday laptop

On a laptop with 16 GB of RAM, your browser, spreadsheets and video calls all need room. Aster uses the system WebView, renders long conversations as you scroll and limits how much preview data it keeps for inactive tasks. With a cloud model, the provider runs inference, keeping model weights out of your laptop’s memory.

**Compare dozens of supplier quotes in parallel.** Split the files into groups and let agents extract prices, delivery dates and payment terms in parallel. Review the first results while the other agents keep working, then combine the results into one spreadsheet.

## Handpicked skills

Drop in an Excel, Word, PowerPoint or PDF file to get started. Ask Aster which store contributed the most to the increase in sales. In this example, the explanation sits next to a dashboard so you can check the numbers for each store as you read.

![Aster in light mode with sample sales data, a daily sales chart and a breakdown by store](docs/res/screenshots/sales-dashboard-en.png)

To turn the analysis into a presentation, ask for three slides covering what drove growth, which stores need attention and what to try next week.

Open **Skill library** on the home screen for six picks covering spreadsheet analysis, market research, collaborative writing, charts, project handoffs and local knowledge bases. Connect Aster Mail, Feishu or WeCom when you need material from those services. Use **View all** or search to find more skills and connectors.

## Scheduled tasks

Start with **Tech Morning Brief** or **Weekly Report Draft** under **24/7 assistant** on the home screen. Review the instructions, schedule and notification settings, then save. Once a task is running or scheduled, open it from the home screen to see the details.

| Start time | Template | What Aster does |
| --- | --- | --- |
| Weekdays at 08:30 | Tech Morning Brief | Picks five to eight highlights from the past 24 hours of tech and product news. |
| Weekdays at 18:00 | Workday Wrap-up | Summarizes progress, blockers and tomorrow’s tasks. |
| Fridays at 17:30 | Weekly Report Draft | Turns project notes into a draft covering results, risks and next week’s plans. |

Keep your computer awake and Aster running, with access to the selected model and source material. Check results in the run history or configure a messaging channel and select a direct or group conversation for delivery.

<details>
<summary>All capabilities</summary>

![Aster in dark mode showing a sample design festival brief alongside a live preview of the ORBIT event page](docs/res/screenshots/event-page-en.png)

| Capability | What you get |
| --- | --- |
| **Cowork sessions** | Long-running tasks on local projects with streaming progress, tool timelines, inline approval dock, session forks, automatic context compaction, and configurable permission presets (`read-only`, `workspace-write`, full access). |
| **Native mobile apps (iOS & Android)** | SwiftUI and Jetpack Compose companion clients over HTTPS/WebSocket for multi-device switching, live session streaming, remote approvals, hold-to-talk voice input, verified artifact downloads, and image sharing. |
| **Office & creative workflows** | Native in-app editing for `.docx`, `.xlsx`, and `.pptx` via live agent bridges, plus guided PPT creation, image generation and in-place editing, and Remotion video workflows. |
| **Artifacts & sharing** | Live side-panel previews for HTML, SVG, Mermaid, images, video, Markdown, code, PDF, Office files, and local web services, with one-click link sharing. |
| **Built-in browser & search** | An in-app browser the agent can drive, with tabs, saved logins, passkey (WebAuthn) support, visual annotations, and built-in web search. |
| **Computer use** | Desktop GUI automation so the agent can operate native apps on Windows x64 and macOS 13 or later. |
| **Multi-agent & delegation** | Create agents with independent personas, models, skills, and working directories; add ready-made experts from the Expert Plaza; spawn subagents or delegate across agents with visible subagent sessions in the sidebar; bind agents to IM channels. |
| **Skills & Kits** | Built-in skills cover documents, spreadsheets, presentations, PDFs, web search, image processing, frontend design, email and skill creation. Install Remotion video, stock research or long-form writing skills from the marketplace. [`SKILLs/`](SKILLs) |
| **DSH plugins & ecosystem** | Install, toggle, or remove DeepSeek Harness plugins from **Settings → Plugins** (using bundled `pnpm`), open the DSH Ecosystem View, use official bundles (AgentTeam, Worktree, LiveShare, DeepSeek Chat Import), and access the built-in `dsh` CLI shim. |
| **MCP connectors** | Add local (`stdio`) or remote (`Streamable HTTP` / `SSE`) MCP servers from the marketplace, sign in with OAuth, and filter which tools each server exposes. |
| **IM channels & slash commands** | WeChat, WeCom, DingTalk, Feishu/Lark, QQ, Telegram, and Discord via Aster's bundled DSH channels driver, with unified slash commands (`/stop`, `/new`, `/model`, `/permission`, `/compact`, `/status`, `/help`) and per-bot agent routing. |
| **Scheduled tasks** | Built-in SQLite scheduler with templates, run logs, per-task working directories, and automatic IM result delivery. |
| **Desktop companion & voice** | A floating orb for quick prompts, screenshots, and actions on selected text (translate, read aloud, and more), plus built-in voice input (ASR). |
| **Memory** | Local Markdown workspace files (`AGENTS.md`, `MEMORY.md`, `SOUL.md`, `USER.md`, daily notes) carry preferences across sessions. Legacy Dreaming diaries remain readable in memory settings. |
| **Models** | Connect Ollama or LM Studio, or configure API keys for OpenAI, Anthropic, Gemini, xAI, OpenRouter, Doubao, Qianfan, StepFun, MiMo and other compatible providers. Deployments with an account service can also offer managed models. |
| **Library** | Unified workspace view of every local artifact and shared file your agents generate across sessions. |

</details>

## Things to try

| Scenario | Example prompt |
| --- | --- |
| Build a local tool | "I still track inventory and sales in Excel. Build a local inventory system that records purchases and sales, calculates stock and profit, and opens in my browser." |
| Analyze local data | "Use `product-growth.xlsx` to build a visual dashboard and summarize the main growth drivers." |
| Make a deck | "Research the AI agent market and turn the findings into a presentation." |
| Check a web dashboard | "Open the ads dashboard every morning, check spend and conversion anomalies, and summarize likely causes." |
| Screen documents | "Turn the resumes in this folder into a screening sheet and shortlist the strongest candidates against the JD." |
| Run scheduled work | "Every weekday at 9 AM, collect yesterday's AI news and send me a concise digest." |
| Dispatch from mobile | *(From iOS / Android on the go)* "Summarize this week's project notes in my workspace folder into a Word weekly report, and ask me before sending the summary." |

## How it works

```mermaid
flowchart LR
  subgraph Mobile["Mobile companion apps (iOS · Android)"]
    iOS["iOS App<br/>SwiftUI · SQLite · Quick Look"]
    Android["Android App<br/>Jetpack Compose · Material 3"]
  end

  subgraph Desktop["Aster Desktop"]
    UI["System WebView<br/>React · Redux · Tailwind<br/>sessions · artifacts · Office editors"]
    Native["GPUI Kit · Rust<br/>Windows · native controls · IPC"]
    Main["Node.js 24 service<br/>Cowork · SQLite · Scheduler<br/>Remote sync · MCP/OAuth · Browser"]
    subgraph DshHost["Bundled DeepSeek Harness"]
      DSH["DSH Agent runtime"]
      HostBundle["Host bundle<br/>host tools · guards · bridges"]
      Channels["Channel bundle<br/>IM channel drivers"]
    end
    UI <-->|"preload IPC"| Native
    Native <-->|"JSON over stdio"| Main
    Main <-->|"session control · config · events"| DSH
    DSH <--> HostBundle
    Main <-->|"inbound · replies"| Channels
  end

  Mobile <-->|"HTTPS · WebSocket<br/>sync · approvals · artifacts"| Main
  DSH --> Models["LLM providers<br/>Built-in · BYOK · Local"]
  HostBundle --> Tools["Local tools<br/>Files · shell · MCP · browser<br/>Office · computer use · DSH plugins"]
  Chat["IM chat apps<br/>WeChat · WeCom · Feishu · DingTalk …"] <--> Channels
```

- **Cowork (Desktop product layer):** Owns sessions, messages, permission presets, artifacts, Office editor bridges, SQLite scheduling, MCP OAuth, remote sync, and IM bindings.
- **[DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness):** Runs the agent as an offline-complete bundled runtime (`@deepseek-ai/dsh`, pinned in [`package.json`](package.json)). Aster layers two first-party Cordis bundles under [`dsh-bundles/`](dsh-bundles):
  - **Host bundle**: model/web-search/MCP bridges, persona and workspace scoping, progressive tool disclosure, approval guards, multi-agent delegation, ops RPC, and privacy/telemetry disabling.
  - **Channel bundle**: native drivers and unified slash commands for WeChat, WeCom, DingTalk, Feishu/Lark, QQ, Telegram, and Discord.
- **Mobile Remote-Control Protocol:** `apps/ios` and `apps/android` negotiate capability-gated data projections over HTTPS and WebSocket (see [`apps/ios/docs/remote-control.md`](apps/ios/docs/remote-control.md)), streaming real-time runs, per-session subscriptions, remote approvals, and SHA-256 verified artifact downloads while keeping execution on your desktop.
- **Desktop host.** The Rust host uses [GPUI Kit](https://gpui-kit.com/) to manage windows and `gpui-webview` to display the React UI. It starts a Node.js 24 service and forwards calls from the page-specific preload bridges to that service.

### Repository structure

```text
Aster/
├── native/             # Rust host, GPUI Kit windows, system WebViews and native services
├── src/                # Node.js service, preload bridges, React/Redux UI and shared types
├── apps/
│   ├── ios/            # Native iOS companion app (Swift / SwiftUI / SQLite)
│   └── android/        # Native Android companion app (Kotlin / Jetpack Compose / Material 3)
├── dsh-bundles/        # Cordis host and channel bundles
├── SKILLs/             # Bundled Aster skills (Office, PDF, Remotion, email, research, etc.)
├── scripts/            # Pinned DSH runtime builder, version-scoped patches, and installer packaging
├── specs/              # Feature, refactor, and bugfix design specs
└── tests/              # Packaging, runtime, and integration tests
```

## Build from source

### Desktop (macOS, Windows & Linux)

The default build opens the local workspace directly. To enable sign-in, set `loginUrl` (sign-in page), `apiOrigin` (scheme, host and optional port) and `termsUrl` (terms of service) before building. All three URLs require HTTPS. Run `npm run pack` again after changing them. [Desktop account configuration](src/shared/auth/accountService.json)

The sign-in page receives `source=aster`, `redirect_uri` and `state`. After authorization, append a one-time `code` and the original `state` to the callback URL, preserving its existing query parameters. Desktop uses `http://127.0.0.1:<dynamic-port>/auth/callback` with `aster://auth/callback` as the fallback. The service must implement `POST /api/auth/exchange`, `POST /api/auth/refresh`, `GET /api/user/profile`, `GET /api/user/quota` and `POST /api/auth/logout`. Cloud sync and managed models use the same API origin.

Install Node.js `>=24.15.0 <25`, npm `>=11.17.0 <12`, current stable Rust with Cargo, Git and `tar`. Use Xcode on macOS, MSVC C++ Build Tools with the Windows SDK and WebView2 Runtime on Windows, or the GTK and WebKitGTK 4.1 development packages on Linux. [Development setup](CONTRIBUTING.md#development-setup)

```bash
npm install

# First run: build DSH and launch the GPUI Kit host
npm run dev:dsh

# Daily development once vendor/dsh-runtime/current is prepared
npm run dev
```

- Set `DSH_NPM_REGISTRY=<url>` to override the npm registry when fetching `@deepseek-ai/dsh`, or `DSH_FORCE_BUILD=1` to force a runtime rebuild.
- Verify the runtime and privacy guard after runtime or patch changes: `npm run dsh:runtime:verify` · `npm run dsh:upgrade-check` · `npm run dsh:e2e`.

> [!NOTE]
> **Open-source public build scope:** Both `apps/ios` (`ASTER_BUILD=public`) and `apps/android` (`-Paster.build=public`) build cleanly from public dependencies with client telemetry disabled by default. Out of the box, public builds run in guest mode so you can explore the full UI, conversation rendering, remote protocol implementation, and unit/device test suites. Account sign-in is cleanly abstracted behind `LoginProviding` (iOS) and `auth-api` / `auth-public` (Android); live device discovery and remote desktop sessions require an authenticated backend integration (Android also supports pointing `ASTER_TEST_API_ORIGIN` to your own HTTPS service).

### iOS (`apps/ios`)

**Prerequisites:** Xcode with **iOS 27.1 SDK or later** (verified with Xcode 27.2; deployment target **iOS 15.0+**), Ruby, and Bundler (`1.17.2` / CocoaPods `1.12.1`).

```bash
cd apps/ios
bundle install --path vendor/bundle
ASTER_BUILD=public bundle exec pod install --deployment
open Aster.xcworkspace
```

Select the `Aster` scheme and an iOS Simulator in Xcode, then click **Run**. See [`apps/ios/README.md`](apps/ios/README.md) for physical-device signing (`Config/Local.xcconfig`), unit tests, Duo foldable layout checks, and staged open-source audits.

### Android (`apps/android`)

**Prerequisites:** Android Studio, JDK 17 or 21, Android SDK Platform 36, and an emulator or device running **Android 7.0 (API 24)+**.

```bash
cd apps/android
./gradlew -Paster.build=public :app:assembleDebug :app:testDebugUnitTest
```

The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`. You can also open `apps/android` directly in Android Studio and run the `app` configuration. See [`apps/android/README.md`](apps/android/README.md) for configuring `ASTER_TEST_API_ORIGIN`, device tests, and open-source audit scripts.

### Package desktop installers

Build on the target OS and architecture. Windows installers require NSIS 3. `npm run pack` stages the application under `release/`. `npm run dist` also creates the archive or installer for the host.

```bash
npm ci
npx rimraf dist dist-desktop

npm run dist:mac:arm64   # macOS Apple Silicon (.dmg)
npm run dist:mac:x64     # macOS Intel (.dmg)
npm run dist:win         # Windows x64 full offline NSIS installer (.exe)
npm run dist:linux       # Linux x64 (.tar.gz)
```

<details>
<summary>Windows channel builds, CDN web installers &amp; packaging pipeline details</summary>

Windows distribution variants (channel builds and CDN web installers):

```bash
# Full offline installer tagged for a distribution channel
npm run dist:win:channel -- --keyfrom <channel> [--silent]

# Lightweight web installer stub that downloads the .nsis.7z app payload from your CDN
npm run dist:win:web -- --keyfrom <channel> [--silent] [--pkg-base-url <cdn-dir> | --pkg-url <package-url>]
```

How the packaging pipeline works:

- **Self-contained DSH runtime:** `scripts/build-dsh-runtime.cjs` fetches the pinned `@deepseek-ai/dsh` npm package (no sibling source checkout required), installs platform/arch production dependencies plus a pinned `pnpm` (`package-manager/pnpm`) for end-user plugin installs, applies version-scoped patches from `scripts/dsh-patches/<dsh.version>/`, prunes redundant heavy native packages (`libreoffice-kit-*`, `sherpa-onnx-*`) that Aster replaces natively, and caches the result under `vendor/dsh-runtime/<target>` (reused automatically when target, versions, and patch hashes match).
- **Desktop payload.** `scripts/package-desktop.cjs` stages the Rust executable, Node.js, production dependencies, UI, service bundles, DSH and skills. It verifies worker files and loads native modules with the packaged Node.js binary.
- **macOS.** `codesign` signs the `.app` and `hdiutil` creates the `.dmg`. See [Packaging](CONTRIBUTING.md#packaging) for signing and notarization settings.
- **Windows.** The packager prepares `selection-hook` and embedded Python. NSIS builds the full installer and optional web installer. Run `npm run setup:mingit` before packaging to include portable Git.
- **Standalone runtime archives:** Maintain CDN-hosted runtime tarballs in `package.json` (`dsh.runtimes`) with `npm run dsh:runtime:pack`, `npm run dsh:runtime:url`, and `npm run dsh:runtime:verify-urls`.

</details>

See [CONTRIBUTING.md](CONTRIBUTING.md) for offline/private-mirror environment variables, upgrading DSH versions, tests, linting, and the full desktop project map.

## Security and privacy

- **Local-first, isolated storage:** Desktop sessions, messages, scheduled tasks, and settings live in a local SQLite database. Under the same user data directory, `dsh-profile/` holds Aster's isolated DSH state and `workspaces/<agentId>/` holds agent instructions and memory — completely separate from any standalone DSH installation.
- **Telemetry disabled by default:** The [host bundle](dsh-bundles/) configuration in `cordis.patch.yml` explicitly disables upstream DSH telemetry and DeepSeek account plugins (verified by `npm run dsh:upgrade-check`). Public iOS and Android builds also ship with client analytics disabled by default and guarded by automated open-source audits.
- **Permission controls and verified remote transfers:** Tool actions follow each session's permission preset (`read-only`, `workspace-write`, or full access) and interactive approvals on desktop or mobile. The desktop UI accesses Node.js services through the Rust host. Mobile artifact caches are strictly isolated per account, space, session, and version, checked with ETag and SHA-256, and purged on sign-out or revocation.

## Contributing

Contributions across Desktop, iOS, Android, Skills, and DSH bundles are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), [`apps/ios/README.md`](apps/ios/README.md), or [`apps/android/README.md`](apps/android/README.md).

## Artwork and attribution

GPT Image generated the [source artwork](build/icons/aster.png). Run `npm run regenerate:icon` on macOS to rebuild the Dock, tray, Windows and in-app icons.

## License

Aster is distributed under the [Apache License, Version 2.0](LICENSE). See [NOTICE](NOTICE) for the original copyright and permission notice. Third-party components retain their own licenses.
