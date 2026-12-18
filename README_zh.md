<div align="center">

<img src="public/logo.png" alt="Aster" width="96" />

# Aster（阿斯特）

**低 CPU 与内存占用 · 精选办公技能 · 7×24 小时桌面助手**

把销售表交给 Aster，找出哪家门店带来的增量最大，做成汇报幻灯片，再让它每周五起草周报。

同一台 Mac、同一道题，发送后 10 秒内，Aster 比 WorkBuddy **平均 CPU 占用低 80.7%**，**内存峰值低 31.1%**。完整答案在 **1.40 秒**后出现，等待时间缩短 **82.0%**。

[查看性能对比](#macos-性能与资源占用) · [试用精选技能](#精选技能) · [设置定时任务](#全天候助手)

[English](README.md) · **简体中文**

</div>

![Aster 首页提供销售分析、竞品调研、会议纪要和演示稿，可直接设置工作日早报与周报](docs/res/screenshots/aster-home-zh.png)

## macOS 性能与资源占用

在同一台 Mac 上，Aster 的九项指标全部优于 WorkBuddy。其中五项在三款应用中排名第一，分别是主窗口出现时间、输入框可见时间、同题回答耗时、问答期间平均 CPU 占用和应用包文件大小。

| 指标 | Aster | 有道龙虾 | WorkBuddy | Aster 较 WorkBuddy 降低 |
| --- | ---: | ---: | ---: | ---: |
| 启动至主窗口出现 | **1.16 秒** | 1.95 秒 | 1.39 秒 | 16.2% |
| 启动至输入框无遮挡 | **1.60 秒** | 3.23 秒 | 2.72 秒 | 41.1% |
| 发送至完整答案出现 | **1.40 秒** | 2.02 秒 | 7.77 秒 | **82.0%** |
| 发送后 10 秒平均 CPU 占用 | **20.57%** | 26.34% | 106.56% | **80.7%** |
| 发送后 10 秒内存峰值 | 1,331.32 MiB | **1,173.13 MiB** | 1,932.93 MiB | **31.1%** |
| 输入框出现后第 8 至 23 秒平均 CPU 占用 | 7.50% | **3.71%** | 18.78% | 60.1% |
| 输入框出现后第 8 至 23 秒平均内存 | 993.77 MiB | **819.98 MiB** | 1,194.03 MiB | 16.8% |
| 应用包文件大小 | **738.38 MiB** | 792.41 MiB | 1,018.59 MiB | 27.5% |
| 应用包磁盘分配量 | 816.89 MiB | **802.69 MiB** | 1,031.55 MiB | 20.8% |

与有道龙虾相比，Aster 的主窗口早 **0.79 秒**出现，同题回答少等 **0.62 秒**，问答期间平均 CPU 占用低 **21.9%**。Aster 的应用包文件合计小 **54.03 MiB**，磁盘实际分配量多 **14.20 MiB**。有道龙虾在启动初期采样时的平均 CPU 占用和内存最低，发送问题后的内存峰值也最低。

测试设备为 M5 Pro、48 GB 内存、macOS 27.0.1。耗时和资源占用取三轮中位数，各应用列用粗体标出最低值。三款应用沿用各自的模型配置，回答耗时包含网络和模型处理时间。

<details>
<summary>测试条件与统计口径</summary>

- **版本与题目**　2026 年 12 月 18 日测试 Aster 2026.12.11、有道龙虾 2026.12.17 和 WorkBuddy 5.13.1。每次新建任务，询问销量从 1,200 件增至 1,500 件的增长率，要求只回答百分数。九次有效回答均为 25%。Aster 和有道龙虾的回答页显示 `deepseek-flash`，WorkBuddy 显示 Hy4 flash。
- **启动与回答**　轮换启动顺序，退出主进程后重新打开应用，保留系统缓存。输入框计时包括关闭有道龙虾每轮出现的活动弹窗。回答从发送开始计时，约每 125 毫秒检查一次画面，直到完整答案出现。
- **CPU 与内存**　输入框出现后第 8 至 23 秒保持窗口无操作，后台服务此时可能仍在初始化。问答指标覆盖发送后的前 10 秒，含回答完成后的时间。约每 200 毫秒采样一次，统计 macOS 同一资源组内的主进程和辅助进程。单个逻辑核满载计为 100%，内存取各进程物理占用之和。
- **磁盘空间**　仅统计 .app 本体。文件大小按普通文件去重求和，磁盘分配量用 `du -sk` 测量。Aster 有 30,435 个普通文件，有道龙虾有 4,245 个。文件系统按块分配空间，小文件较多会增加分配开销。差值和降幅按未舍入数据计算。

</details>

## 给日常办公留出 CPU 和内存

在一台 16 GB 内存的笔记本上，浏览器、电子表格和视频会议都要占用资源。Aster 复用系统自带的 WebView，长对话随滚动按需渲染，后台任务的预览缓存也有上限。选用云端模型时，推理由服务端完成，模型权重无需载入本机内存。

**几十份报价单，可以分组并行核对。** 让多个智能体各自处理一组文件，提取单价、交期和付款条件。哪一组先完成，你就先核对哪一组，其他任务继续跑，最后再汇总成一张比价表。

## 精选技能

直接拖入 Excel、Word、PPT 或 PDF 就能开始。比如问 Aster「哪家店贡献的销量增量最大？」左侧解释滨江店为什么占了六成，右侧看板列出各店销量和增量，方便逐项核对。

![Aster 浅色模式示例，门店销售分析旁显示每日销量趋势图和三家门店的销量对比](docs/res/screenshots/sales-dashboard-zh.png)

需要把分析做成汇报时，可以接着说「用三页 PPT 讲清增长来自哪里、哪些门店需要关注、下周可以试什么」。

首页「技能库」精选了表格数据分析、咨询研究报告、文档协作撰写、数据图表、项目交接单和本地知识库整理。需要读取邮件或协作资料时，再连接 Aster 邮件、飞书或企业微信。点「查看全部」或直接搜索，可以找到其余技能和连接器。

## 全天候助手

首次使用时，在首页「7×24 助手」点「科技早报」或「周报草稿」，确认指令、执行时间和通知渠道后保存。之后，首页会显示正在执行或即将运行的任务，点击即可查看详情。

| 开始时间 | 模板 | 交给 Aster 的工作 |
| --- | --- | --- |
| 工作日 08:30 | 科技早报 | 从过去 24 小时的科技与产品动态中挑出 5 到 8 条重点。 |
| 工作日 18:00 | 每日工作收尾 | 整理当天进展、遇到的问题和明日待办。 |
| 周五 17:30 | 周报草稿 | 根据项目记录起草周报，列出本周成果、风险和下周计划。 |

要让任务按时执行，请保持电脑唤醒、Aster 运行，并确保所选模型和资料可用。你可以在执行历史里查看结果，也可以配置消息渠道，在任务中选择接收结果的私聊或群聊。

<details>
<summary>完整能力一览</summary>

![Aster 深色模式示例，左侧是设计艺术节的活动需求，右侧实时预览 ORBIT 活动网页](docs/res/screenshots/event-page-zh.png)

| 能力 | 说明 |
| --- | --- |
| **Cowork 会话** | 围绕本地项目执行长任务，实时展示进度、工具时间线与输入框上方内联审批坞，支持会话分叉、上下文自动压缩，以及可配置的权限预设（`read-only`、`workspace-write`、完全访问）。 |
| **原生移动端 App（iOS & Android）** | 基于 SwiftUI 与 Jetpack Compose 的原生移动客户端，通过 HTTPS / WebSocket 实现多设备切换、实时进度同步、远程审批、语音输入、SHA-256 校验产物下载与长图分享。 |
| **Office 与内容创作** | 原生实时编辑 `.docx`、`.xlsx`、`.pptx` 并支持 Agent 同步修改；同时提供向导式 PPT 创作、图片生成与原地编辑、Remotion 视频创作流程。 |
| **产物预览与分享** | 侧边栏实时预览 HTML、SVG、Mermaid、图片、视频、Markdown、代码、PDF、Office 文档与本地 Web 服务，支持一键生成分享链接。 |
| **内置浏览器与联网搜索** | Agent 可直接操控的应用内浏览器，支持多标签页、保存登录状态、通行密钥（Passkey / WebAuthn）、页面批注，并内置联网搜索能力。 |
| **电脑操控** | 桌面 GUI 自动化，让 Agent 操作原生桌面应用，支持 Windows x64 和 macOS 13 及以上版本。 |
| **多 Agent 与子 Agent 委派** | 创建拥有独立人设、模型、技能和工作目录的 Agent；从专家广场添加现成专家；支持派生子 Agent 与跨 Agent 委派（侧边栏可查看子 Agent 会话）；支持按渠道绑定不同 Agent。 |
| **技能与套件** | 内置文档、表格、演示文稿、PDF、联网搜索、图片处理、前端设计、邮件和技能创建。Remotion 视频、股票研究、长文写作等可从市场安装。[`SKILLs/`](SKILLs) |
| **DSH 插件与生态中心** | 在 **设置 → 插件** 中直接安装、启停或卸载 DeepSeek Harness 插件（由内置 `pnpm` 驱动），打开 DSH 生态视图，兼容官方实验能力（AgentTeam、Worktree、LiveShare、DeepSeek 对话导入）与内置 `dsh` CLI。 |
| **MCP 连接器** | 从市场添加本地（`stdio`）或远程（`Streamable HTTP` / `SSE`）MCP 服务，支持 OAuth 登录，并可为每个服务单独筛选开放的工具。 |
| **IM 渠道与斜杠命令** | 通过 Aster 内置的 DSH 渠道包支持微信、企业微信、钉钉、飞书/Lark、QQ、Telegram 和 Discord，支持统一斜杠命令（`/stop`、`/new`、`/model`、`/permission`、`/compact`、`/status`、`/help`）与多实例分 Agent 路由（Telegram / Discord 在英文界面下显示）。 |
| **定时任务** | 内置 SQLite 调度器，提供开箱即用的任务模板、执行历史、独立工作目录，并支持将执行结果推送到 IM 渠道。 |
| **桌面悬浮球与语音输入** | 桌面常驻悬浮球，支持快速发起任务、截图提问以及划词翻译/朗读等快捷操作，同时内置语音输入（ASR）。 |
| **记忆** | Agent 通过本地 Markdown 工作区文件（`AGENTS.md`、`MEMORY.md`、`SOUL.md`、`USER.md` 及每日笔记）跨会话延续偏好；历史梦境日记可在记忆设置中查阅。 |
| **模型** | 在模型设置中接入 Ollama、LM Studio，或配置 OpenAI、Anthropic、Gemini、xAI、OpenRouter、豆包、千帆、阶跃星辰、MiMo 等服务的 API Key。接入账号服务后，用户还可使用该服务提供的模型。 |
| **我的文件** | 跨会话汇总所有 Agent 生成的本地产物与已分享文件，在一处统一检索与管理。 |

</details>

## 试试这些任务

| 场景 | 示例指令 |
| --- | --- |
| 本地工具 | "我还在用 Excel 记录库存和销售，帮我做一个本地进销存系统，可以录入进货和销售，自动计算库存和利润，并能在浏览器打开。" |
| 数据分析 | "基于 `product-growth.xlsx` 做一个可视化看板，并总结主要增长原因。" |
| 汇报 PPT | "调研 AI Agent 市场格局，并把结论整理成一份演示文稿。" |
| 网页巡检 | "每天早上打开广告后台，检查消耗和转化是否异常，并总结可能原因。" |
| 文档筛选 | "把这个文件夹里的简历整理成筛选表，对照 JD 选出最匹配的人。" |
| 定时任务 | "每个工作日早上 9 点收集昨天的 AI 新闻，并发我一份简洁摘要。" |
| 手机远程派活 | *（出门在外用 iOS / Android）*"整理我工作区目录里本周的项目记录，生成一份 Word 周报草稿，发送前先等我审批。" |

## 工作原理

```mermaid
flowchart LR
  subgraph Mobile["移动端 App（iOS · Android）"]
    iOS["iOS 客户端<br/>SwiftUI · SQLite · Quick Look"]
    Android["Android 客户端<br/>Jetpack Compose · Material 3"]
  end

  subgraph Desktop["Aster 桌面端"]
    UI["系统 WebView<br/>React · Redux · Tailwind<br/>会话 · 产物 · Office 编辑器"]
    Native["GPUI Kit · Rust<br/>窗口 · 原生控件 · IPC"]
    Main["Node.js 24 服务<br/>Cowork · SQLite · 定时任务<br/>远程同步 · MCP/OAuth · 内置浏览器"]
    subgraph DshHost["内置 DeepSeek Harness"]
      DSH["DSH Agent 运行时"]
      HostBundle["宿主扩展包<br/>宿主工具 · 权限守卫 · 桥接"]
      Channels["渠道扩展包<br/>IM 渠道驱动"]
    end
    UI <-->|"preload IPC"| Native
    Native <-->|"JSON over stdio"| Main
    Main <-->|"会话控制 · 配置 · 事件"| DSH
    DSH <--> HostBundle
    Main <-->|"收件 · 回复"| Channels
  end

  Mobile <-->|"HTTPS · WebSocket<br/>状态同步 · 远程审批 · 产物交付"| Main
  DSH --> Models["大模型服务<br/>内置 · 自有 Key · 本地模型"]
  HostBundle --> Tools["本地工具<br/>文件 · 终端 · MCP · 浏览器<br/>Office · 电脑操控 · DSH 插件"]
  Chat["聊天应用<br/>微信 · 企微 · 飞书 · 钉钉 …"] <--> Channels
```

- **Cowork（桌面产品层）：** 负责会话、消息、权限预设、产物预览、Office 编辑器桥接、SQLite 定时调度、MCP OAuth、手机远程同步与 IM 绑定。
- **[DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness)：** 以离线完整的内置运行时运行 Agent（`@deepseek-ai/dsh`，版本锁定在 [`package.json`](package.json)）。Aster 在 [`dsh-bundles/`](dsh-bundles) 下叠加了两个自研 Cordis Bundle：
  - **宿主扩展包**：模型 / 联网搜索 / MCP 桥接、人设与记忆作用域隔离、渐进式工具披露、权限审批守卫、多 Agent 委派、运维 RPC 以及遥测禁用保护。
  - **渠道扩展包**：微信、企业微信、钉钉、飞书/Lark、QQ、Telegram、Discord 渠道驱动及统一斜杠命令。
- **移动端远控协议：** `apps/ios` 与 `apps/android` 通过 HTTPS 与 WebSocket 协商支持的数据投影版本与设备能力（详见 [`apps/ios/docs/remote-control.md`](apps/ios/docs/remote-control.md)），实现分会话实时订阅、远程审批与带 SHA-256 校验的产物传输，同时确保所有工具调用仍在你的电脑本地受控执行。
- **桌面宿主**使用 Rust 和 [GPUI Kit](https://gpui-kit.com/) 管理窗口，通过 `gpui-webview` 展示 React 界面。宿主启动 Node.js 24 服务，并将各页面 preload 桥的调用转发给该服务。

### 仓库结构

```text
Aster/
├── native/             # Rust 宿主、GPUI Kit 窗口、系统 WebView 和原生服务
├── src/                # Node.js 服务、preload 桥、React/Redux 界面和共享类型
├── apps/
│   ├── ios/            # 原生 iOS 客户端（Swift / SwiftUI / SQLite）
│   └── android/        # 原生 Android 客户端（Kotlin / Jetpack Compose / Material 3）
├── dsh-bundles/        # DSH 宿主与渠道扩展包
├── SKILLs/             # 内置技能集合（Office、PDF、Remotion 视频、邮件、调研等）
├── scripts/            # 锁定版本 DSH 运行时构建脚本、版本化补丁与安装包打包链路
├── specs/              # 功能、重构与修复设计文档
└── tests/              # 打包门禁、运行时校验与集成测试
```

## 从源码构建

### 桌面端（macOS、Windows 和 Linux）

默认构建直接进入本地工作区。要启用账号登录，请在构建前填写 `loginUrl`（登录页）、`apiOrigin`（仅含协议、主机及可选端口）和 `termsUrl`（服务协议页）。三个地址均需使用 HTTPS。修改后重新运行 `npm run pack`。[桌面账号配置](src/shared/auth/accountService.json)

登录页接收 `source=aster`、`redirect_uri` 和 `state`。授权成功后，向指定回调地址追加一次性 `code` 和原样返回的 `state`，保留已有查询参数。桌面端优先使用 `http://127.0.0.1:<动态端口>/auth/callback`，备用地址为 `aster://auth/callback`。账号服务需实现 `POST /api/auth/exchange`、`POST /api/auth/refresh`、`GET /api/user/profile`、`GET /api/user/quota` 和 `POST /api/auth/logout`。云同步和服务端模型也使用同一 API 地址。

请安装 Node.js `>=24.15.0 <25`、npm `>=11.17.0 <12`、当前稳定版 Rust 和 Cargo、Git 及 `tar`。macOS 需安装 Xcode，Windows 需安装 MSVC C++ 生成工具、Windows SDK 和 WebView2 Runtime，Linux 需安装 GTK 和 WebKitGTK 4.1 开发包。[开发环境](CONTRIBUTING_zh.md#开发环境)

```bash
npm install

# 首次运行为当前平台构建锁定版本的 DSH 运行时并启动 GPUI Kit 宿主
npm run dev:dsh

# vendor/dsh-runtime/current 准备好后，日常开发直接使用
npm run dev
```

- 可用 `DSH_NPM_REGISTRY=<地址>` 覆盖拉取 `@deepseek-ai/dsh` 的 npm registry，用 `DSH_FORCE_BUILD=1` 强制重建运行时。
- 调整运行时或补丁后，可依次执行验证：`npm run dsh:runtime:verify` · `npm run dsh:upgrade-check` · `npm run dsh:e2e`。

> [!NOTE]
> **公开开源构建说明：** `apps/ios`（`ASTER_BUILD=public`）与 `apps/android`（`-Paster.build=public`）均可仅凭公开依赖直接编译，且默认关闭客户端行为统计。公开版支持以访客模式启动并体验完整界面、会话渲染、远控协议实现与单元测试/设备测试；账号登录已通过 `LoginProviding`（iOS）与 `auth-api` / `auth-public`（Android）解耦抽象，设备发现与在线远程控制需要接入已鉴权的后端服务（Android 同时支持通过 `ASTER_TEST_API_ORIGIN` 指向你自己的 HTTPS 测试服务）。

### iOS 客户端（`apps/ios`）

**环境要求：** 带 **iOS 27.1 或更新 SDK** 的 Xcode（已使用 Xcode 27.2 验证，应用最低支持 **iOS 15.0+**）、Ruby 和 Bundler（`1.17.2` / CocoaPods `1.12.1`）。

```bash
cd apps/ios
bundle install --path vendor/bundle
ASTER_BUILD=public bundle exec pod install --deployment
open Aster.xcworkspace
```

在 Xcode 中选择 `Aster` Scheme 与已安装的 iOS 模拟器后点击 **Run**。真机签名（`Config/Local.xcconfig`）、单元测试、Duo 折叠适配检查与开源提交审计详见 [`apps/ios/README_zh.md`](apps/ios/README_zh.md)。

### Android 客户端（`apps/android`）

**环境要求：** Android Studio、JDK 17 或 21、Android SDK Platform 36，以及 **Android 7.0（API 24）及以上** 的模拟器或真机。

```bash
cd apps/android
./gradlew -Paster.build=public :app:assembleDebug :app:testDebugUnitTest
```

生成的调试包位于 `app/build/outputs/apk/debug/app-debug.apk`，也可在 Android Studio 中直接打开 `apps/android` 运行 `app` 配置。配置自定义测试接口（`ASTER_TEST_API_ORIGIN`）、设备测试与开源文件审计详见 [`apps/android/README_zh.md`](apps/android/README_zh.md)。

### 打包桌面端安装程序

请在与目标操作系统和架构一致的机器上打包。Windows 安装器需要 NSIS 3。`npm run pack` 将应用目录生成到 `release/`，`npm run dist` 还会创建当前平台对应的归档文件或安装程序。

```bash
npm ci
npx rimraf dist dist-desktop

npm run dist:mac:arm64   # macOS Apple 芯片（.dmg）
npm run dist:mac:x64     # macOS Intel 芯片（.dmg）
npm run dist:win         # Windows x64 完整离线 NSIS 安装包（.exe）
npm run dist:linux       # Linux x64 (.tar.gz)
```

<details>
<summary>Windows 渠道包、在线安装器与打包流水线说明</summary>

Windows 渠道包与在线安装器（基于同一条 `dist:win` 链路）：

```bash
# 指定渠道的完整离线安装包
npm run dist:win:channel -- --keyfrom <渠道> [--silent]

# 轻量在线安装器（stub，安装时从 CDN 下载 .nsis.7z 主包）
npm run dist:win:web -- --keyfrom <渠道> [--silent] [--pkg-base-url <CDN 目录> | --pkg-url <主包地址>]
```

打包方案说明：

- **自包含 DSH 运行时：** `scripts/build-dsh-runtime.cjs` 直接拉取 `package.json` 锁定的 `@deepseek-ai/dsh` npm 包（无需再维护同级源码仓库），按目标平台和架构安装生产依赖及锁定版本的 `pnpm`（`package-manager/pnpm`，供用户安装 DSH 插件），应用 `scripts/dsh-patches/<dsh.version>/` 下的版本化补丁，裁剪 Aster 已原生替代的重型依赖（`libreoffice-kit-*`、`sherpa-onnx-*`），并缓存在 `vendor/dsh-runtime/<target>`（目标、版本与补丁哈希一致时自动复用）。
- **桌面端资源**由 `scripts/package-desktop.cjs` 汇集，包含 Rust 可执行文件、Node.js、生产依赖、界面、服务、DSH 和技能。脚本会校验后台任务文件，并用随包提供的 Node.js 加载原生模块。
- **macOS** 使用 `codesign` 签名 `.app`，再用 `hdiutil` 生成 `.dmg`。签名和公证配置见[打包说明](CONTRIBUTING_zh.md#打包)。
- **Windows** 打包时构建 `selection-hook` 并准备内置 Python，随后由 NSIS 生成完整安装器和可选的在线安装器。打包前运行 `npm run setup:mingit` 可附带便携版 Git。
- **独立运行时分发包：** 可通过 `npm run dsh:runtime:pack`、`npm run dsh:runtime:url` 和 `npm run dsh:runtime:verify-urls` 生成并登记 `package.json` 中的 `dsh.runtimes` CDN 分发包。

</details>

更多细节（离线/私有源环境变量、升级 DSH 版本、测试与 Lint、桌面端完整项目地图）请参阅 [CONTRIBUTING_zh.md](CONTRIBUTING_zh.md)。

## 安全与隐私

- **本地优先、数据隔离：** 桌面会话、消息、定时任务与配置保存在应用数据目录的 SQLite 数据库中；同目录下的 `dsh-profile/` 保存 Aster 专用的 DSH 状态，`workspaces/<agentId>/` 保存 Agent 指令与记忆，与用户独立安装的 DSH 完全隔离。
- **默认禁用遥测：** [宿主扩展包](dsh-bundles/)的 `cordis.patch.yml` 显式禁用了所有上游 DSH 遥测与 DeepSeek 账号插件（由 `npm run dsh:upgrade-check` 自动门禁校验）；公开版 iOS / Android 构建同样默认关闭客户端行为统计，并受自动化开源审计门禁保护。
- **权限控制与可校验的远程传输：** 工具调用遵循会话权限预设（`read-only`、`workspace-write`、完全访问）及桌面端 / 移动端交互审批。桌面界面通过 Rust 宿主调用 Node.js 服务。移动端产物缓存按账号、空间、会话与版本严格隔离，下载校验 ETag 与 SHA-256，并在退出登录或撤销授权时自动清理。

## 参与贡献

欢迎参与桌面端、iOS、Android、技能与 DSH Bundle 各个方向的贡献。请先阅读 [CONTRIBUTING_zh.md](CONTRIBUTING_zh.md)、[`apps/ios/README_zh.md`](apps/ios/README_zh.md) 或 [`apps/android/README_zh.md`](apps/android/README_zh.md) 搭建开发环境。

## 图标与来源

[Logo 原图](build/icons/aster.png) 由 GPT Image 生成。在 macOS 上运行 `npm run regenerate:icon` 可以重新生成 Dock、托盘、Windows 和应用内图标。

## 许可证

Aster 采用 [Apache License 2.0](LICENSE)。原始版权与许可声明见 [NOTICE](NOTICE)。第三方组件沿用各自的许可证。
