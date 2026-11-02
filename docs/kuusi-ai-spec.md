# Kuusi AI — 设计规格说明书

## 概述与目标

Kuusi AI 是以**文档写作为中心**的 AI 协作工具，目标是让用户在 JupyterLab 的学术写作工作流中流畅地与 AI 协作，并将 AI 生成的内容精准、选择性地插入当前 Notebook 或 Markdown 文件。

**解决的核心问题**：主流 AI 聊天把回复渲染成一整块（数学经 rendermime/MathJax、代码经高亮），用户拿不到可选中复制的**源文本**，也无法**按块**精准插入到文档。Kuusi AI 将 AI 响应拆分为可独立操作的 Markdown 块，每块附带 **[+] 插入按钮**，插入的是**原始 Markdown 文本**，彻底绕开"渲染后无法取回源码"的问题。

**与 Jupyter AI 的关系**：Kuusi AI **完全独立，无需安装 Jupyter AI**。它用官方 `acp` 库**自驱** AI agent（用户 Claude 订阅，免 API Key），自管会话 / 流式 / 权限 / usage；**原生格式为 `.agent`**（ZIP 会话容器，见 `agent-specification.md`），并可**只读导入** Jupyter AI 的 `.chat`。定位上专注于**以文档为中心的写作协作**（块级渲染、选择性插入、工作区上下文、富控制面）。

| 维度 | Jupyter AI | Kuusi AI |
|------|-----------|---------|
| 核心定位 | AI agent 执行任务 | AI 写作助手（独立，不依赖 Jupyter AI） |
| 响应渲染 | 整轮渲染（rendermime/MathJax） | 块级渲染 + 原始文本插入 |
| 插入单位 | 整轮回复 | 单个段落 / 代码块 / 公式块 |
| 存储 | `.chat`（Yjs/RTC 协同文档） | `.agent`（ZIP 容器）；`.chat` 只读导入 |
| 上下文 | 通用 | 项目工作区 + 关联文档 |
| 协议层 | ACP + MCP（经 persona 运行时） | 自管 ACP（`acp` 库自驱）+ 只读 MCP |

---

## Jupyter AI 3.x 架构调研与技术栈决策

> 本节基于对本地安装的 Jupyter AI 3.2.0 全家桶（`jupyterlab_chat` 0.25.2、
> `jupyter_ai_acp_client` 0.3.3、`jupyter_ai_persona_manager` 0.3.0、
> `@jupyter/chat` / `jupyter-chat-components` 0.7.0、`agent-client-protocol` 0.11.1）
> 源码逐层核对后写成，用来修正本规格最初几处基于假设的设计。

### 调研发现

1. **Jupyter AI 3.x 不是单体，而是分层包。** `jupyter_ai` 本体几乎是空壳，真正干活的是：
   `jupyterlab_chat`（`.chat` 文档模型）、`@jupyter/chat`（React 前端 UI + 扩展点）、
   `jupyter_ai_persona_manager` + `jupyter_ai_acp_client`（AI 执行层）、
   以及 `@jupyter/ydoc` + `@jupyter/collaborative-drive` + `pycrdt`（协同底座）。

2. **`.chat` 不是普通 JSON 文件。** 它背后是 `YChat(YBaseDoc, BaseChatModel)`
   （`jupyterlab_chat/ychat.py`）——一个基于 Yjs/pycrdt 的**实时协同文档**：
   `messages`/`users`/`metadata`/`attachments` 均为 Yjs `Array`/`Map`，通过 RTC room
   （id = `{format}:{type}:{file_id}`）和 websocket 同步，并用 awareness 频道
   （`WRITERS_AWARENESS_KEY = "writers"`）广播"谁正在写"。磁盘上的 JSON 只是序列化快照。
   **因此"把 `.chat` 当 JSON 读写并 append"会与协同房间冲突、丢数据——本规格最初的核心假设被推翻。**

3. **为什么用 CRDT 而非 JSON：** 为了支持**流式 + 多方写入**。AI persona 以一个 "writer"
   身份把 token 增量写入共享 Y 文档，所有客户端经 awareness 实时看到逐字追加；多 persona /
   多用户 / 多标签页可无冲突并发。普通 JSON 做流式只能整文件反复重写。

4. **`@jupyter/chat` 的扩展点几乎是为本规格量身定做的**（token 见 `tokens.ts` 及各 registry）：

   | 本规格需求 | 复用的扩展点 |
   |---|---|
   | 顶部工作区 / 关联文档栏 | `ChatPreambleRegistry` |
   | 输入框旁上下文滑杆 | `IInputToolbarRegistryFactory` |
   | "当前活动单元格"上下文 | `ActiveCellManager`（前端已解决，无需后端感知） |
   | 选中内容粘入聊天 | `SelectionWatcher` |
   | 关联文档 / 附件 | `IAttachmentOpenerRegistry` + `NotebookAttachment`/`FileAttachment` |
   | `@` 提及 / 斜杠命令 | `IChatCommandRegistry` |
   | 每条消息的操作栏 | `messageFooterRegistry`（**每条消息**一个，left/center/right 三槽） |

5. **块级 [+] 的可行性（spike 结论）：** 消息正文由 `message-renderer.tsx` 的
   `MessageRenderer` 组件把整段 body 当**一整块**走 `rmRegistry`（rendermime）渲染——
   **没有**"替换消息渲染器"的公开插口。但该组件渲染完后，会
   `renderer.node.querySelectorAll('pre')` 并给**每个代码块**注入一个 `CodeToolbar`
   React portal——**逐块挂 UI 正是 Jupyter AI 自己已在用的手法**。因此块级 [+] 可行，
   但只能走 DOM 后处理，而非公开扩展点（详见决策 A）。顺带确认：公式走 rendermime/MathJax，
   **无需引入 KaTeX**（`@jupyter/chat` 前端栈为 React 18 + MUI）。

6. **ACP / MCP 已出厂，不该自己造：**
   - ACP persona 经 entry point `jupyter_ai.personas` 发现；`claude-acp`
     （`executable = ["claude-agent-acp"]`）已随包发好，**用用户 Claude 订阅、免 API Key**，
     正是本规格想要的场景。新增一个 agent 仅需 ~5 行子类化 `BaseAcpPersona`。
   - `BaseAcpPersona` 已处理子进程生命周期、1 chat = 1 session、slash 命令、session 模式、
     token/usage 记账、session 恢复与 compaction、权限确认——数百行生产级代码。
     **本规格最初"ACP 客户端 < 20 行"的估计偏差一到两个数量级。**
   - MCP server 为**声明式配置**（`McpServerStdio{command,args}` /
     `McpServerHttp{type,url,headers}`，收于 `McpSettings`），persona→MCP 管道已铺好。

### 技术栈决策

> 以下决策已随方向迭代至**纯自管（路线 B）**：Kuusi **完全独立、无需 Jupyter AI**，
> 自建聊天视图、自驱 ACP、原生 `.agent` 存储。上面"发现 #4/#5"（`@jupyter/chat` 扩展点、
> 消息渲染 spike）描述的是**被否决的"增强 jupyterlab-chat"备选**，保留作为选型依据。

- **决策 A（前端）：Kuusi 保持 Lumino / 原生 DOM 技术栈，自建聊天视图，不引入 React/MUI。**
  因为自己拥有渲染器，**块级 [+] 是一等能力**：用 `marked` 把 AI body 拆块、各块独立渲染
  （公式走 rendermime/MathJax）、每块挂原生 [+]。这消除了"增强 jupyterlab-chat"方案里唯一
  的脆弱耦合（对 `.jp-chat-rendered-message` 做 `MutationObserver` 后处理）。
  _被否决的备选：_ 以 `@jupyter/chat` 的 registry + DOM 后处理做增强插件——省力但块级 [+]
  只能扒别人渲染后的 DOM（脆）、且要引入 React/MUI，故不采用。

- **决策 B（后端）：自管 ACP，不复用 Jupyter AI 的 persona 运行时。**
  用官方 `acp` 库自己驱动 agent。促因是实际使用暴露的两类问题（MCP 配置脑裂 + 静默失败、
  UI 过薄未暴露协议富能力）。理由与权衡见「为什么自管 ACP」。

- **决策 C（定位）：独立产品，不是 `jupyterlab-chat` 的附庸，分两步交付。**
  _第一步_ 自建 Chat 视图：打开 `.agent`（原生）/ 导入 `.chat`（只读）、块级渲染 + [+] 插入、
  `.agent` 存储——**无 live agent、无后端、不装 Jupyter AI**。_第二步_ 自驱 ACP：live 流式
  对话 + usage / 权限 / 模式富控制面 + 只读 MCP。差异化锁定在**块级拆分 + 插入原始 Markdown**
  与**自管带来的富控制面**。

> 下文"协议架构 / 面板布局 / 块系统 / 插入逻辑 / 上下文滑杆"等产品设计仍然有效。
> "后端架构 / 实现路线图"已按纯自管改写。

---

## 为什么自管 ACP

> 这里的"自管 ACP"指：Kuusi 用官方 `acp` Python 库（pip 包 `agent-client-protocol`，
> 导入名 `acp`）**自己驱动** `claude-agent-acp` 等 agent 子进程，自己处理会话、流式、
> 权限、usage，而**不**依赖 `jupyter_ai_acp_client` 的 persona 运行时与 `jupyterlab-chat`。
> 下列理由均在本机 Jupyter AI 3.2.0 源码/实机中核实。

根本判断：**Jupyter AI 在 ACP/MCP 这套富协议之上只做了最薄的一层壳。** 它的两个实际痛点
都源于此，而解法恰好是 Kuusi 的差异化机会。

### 理由一：MCP 配置脑裂 + 静默失败

实机中遇到"Jupyter AI 的 Claude 连不上 MCP"，根因是**两套工具读两个互不相通的配置文件**：

- Jupyter AI 的 ACP 客户端**只读** chat 文件目录（向上找、受 `root_dir` 限制）里的
  `.jupyter/mcp_settings.json`，经 `session/new(mcp_servers=...)` 传给 agent
  （`jupyter_ai_acp_client/default_acp_client.py::_get_mcp_servers`、
  `jupyter_ai_persona_manager/persona_manager.py::get_mcp_settings`）。
- 用户早已在 **Claude Code 的 `~/.claude.json`**（项目级作用域）里配好了 MCP server——
  Jupyter AI **完全不读**它。于是 `get_mcp_settings()` 返回 `None`，每次都用
  `mcp_servers=[]` 建会话，MCP 永远不出现。
- 更糟的是**全程静默**：`get_mcp_settings()` 对 JSON 解析/校验错误 `try/except` 只记一行
  服务端日志；配置文件格式又与 Claude 不同（顶层键是 `mcp_servers` 蛇形、`env`/`headers`
  是 `[{name,value}]` 列表），照搬 Claude 格式会被静默吞掉。

**自管 ACP 的解法**：Kuusi 自己构造 `session/new` 时，可以**直接复用用户已有的 MCP 配置**
（项目 `.mcp.json` / `~/.claude.json`），不再要求用户维护第三份 `.jupyter/mcp_settings.json`；
且加载失败**显式报到前端**，不静默。

### 理由二：UI 过薄，协议里的富能力没被暴露

用户想要"调上下文长度、看 usage、控制 agent 文件访问权限"等——这些**ACP 协议和
`BaseAcpPersona` 后端其实都已在传、已解析**，只是 Jupyter AI 的 UI 没画出来：

| 想要的控制 | 协议/后端**已提供**（实现锚点） |
|---|---|
| 查看 usage / 成本 | `base_acp_persona` 的 `_acp_context_usage: UsageUpdate`（当前窗口占用、窗口大小、累计成本）、`_acp_session_usage: Usage`（累计吞吐）；`acp` 库有 `Usage`/`UsageUpdate` 类型 |
| 调上下文 / 模型 / 模式 | `_acp_history_cap`（注入历史消息上限）；agent 广播的 `config_options`（model / mode / model_config 三类），经 `session/set_config_option`（`acp/interfaces.py::set_config_option`）设置 |
| 控制文件/工具权限 | 完整权限请求流：`jupyter_ai_acp_client/permission_manager.py` + ACP `RequestPermission`——每次动文件/执行前带**具体路径/命令**请求，用户以 `option_id`（allow once / allow always / reject）回应 |

**自管 ACP 的解法**：Kuusi 拥有 UI 后，把这些已到手的数据做成一等控制面——
**usage/上下文占用仪表**、**上下文/模型/模式旋钮**（正好承接产品设计里的"上下文滑杆"）、
以及**带路径白名单与持久策略的权限面板**（Jupyter AI 完全没有，对"别让 agent 乱碰论文
目录"很关键）。这些主要是 UI 工作，数据已由协议送达。

### 理由三：独立性与存储自主

自管 ACP 顺带让 Kuusi **不装 Jupyter AI 也能跑**，并摆脱 `jupyterlab-chat` 的 CRDT/RTC 栈：
存储走"自己拥有的 `.agent`（解包工作目录热路径 + 时点原子打包）"（见"后端架构"），数据格式自主、
易变的 `.chat` schema 挂了也不丢数据。同时消除了增强路线里唯一的脆弱耦合
（扒 `.jp-chat-rendered-message` 的 DOM）——因为渲染器由我们自己拥有。

### 代价（如实列出）

- **要自己扛 ACP 桥**：子进程生命周期、流式转发、会话恢复/compaction、权限交互——即原本
  `BaseAcpPersona` 承担的数百行。但不是从零：`acp` 是**带类型的官方库**，我们是在其上
  读写定义清楚的协议字段（`new_session`/`load_session`、`UsageUpdate`、`SessionMode`、
  `RequestPermission`），而非逆向协议。
- **部分能力依赖 agent 广播**：usage / modes / config_options 要 agent 发才有；Claude
  （`claude-agent-acp`，已核实 `mcpCapabilities: {http:true, sse:true}`）三者都发，换冷门
  agent 可能缺项。
- **失去白送项**：jupyterlab-chat 的协同、presence、`.chat` 分享即互操作需自行取舍
  （协同对单人学术写作价值低，见"CRDT 对我们的意义"的讨论）。

### 分阶段落地

1. **第一步**自建 Chat 视图（纯前端、零后端、不装 Jupyter AI）：打开 `.agent` / 导入 `.chat`、
   块级渲染 + [+] 插入、`.agent` 存储，**最低成本验证块级插入 UX**。此阶段无 live agent。
2. **第二步**加自管 ACP：用 `acp` 库自驱 agent、复用用户 MCP 配置、做 usage / 权限 / 模式
   富控制面，live 流式对话。

---

## 协议架构

Kuusi 复用 **ACP + MCP 这套开放协议**（由 Jupyter AI 验证过可行），但**自管 ACP 客户端**
（见"为什么自管 ACP"）——由 Kuusi 用官方 `acp` 库自驱 agent，而非经 Jupyter AI 的 persona
运行时。两个协议职责分离，**插入在前端、MCP 只读**：

```
Kuusi 聊天 UI（自有视图 · 块级渲染 · 富控制面）
    │  ├─ 流式写入 → 解包工作目录（conversation.jsonl + artifacts/）热路径 → 时点打包为 .agent
    │  └─ [+] 插入 → 直接操作活动的 Notebook / Markdown widget（不经 MCP）
    ↓ ACP（Agent Client Protocol，官方 `acp` 库自驱）
    ↓ JSON-RPC 2.0 over stdin/stdout
claude-agent-acp / 其他 ACP agent（用户 Claude 订阅，无需 API Key）
    ↓ MCP（Model Context Protocol，复用用户已有 MCP 配置）
Kuusi MCP Server（只读：工作区文件树 + 读取文件）
```

### ACP — 对话层

| 职责 | 说明 |
|------|------|
| 协议 | JSON-RPC 2.0 over stdin/stdout |
| 发布方 | Zed Industries，2025 年 8 月，开放标准 |
| 解决什么 | 前端如何向 AI agent 发消息、收回复、协商权限与 usage |
| Kuusi 用途 | Kuusi 用官方 `acp` 库**自驱** `claude-agent-acp`（用户 Claude 订阅，无需 API Key），自管会话 / 流式 / 权限 / usage |
| 支持的 agent | Claude Code、Gemini CLI、Codex CLI、GitHub Copilot 等（任何 ACP agent） |

### MCP — 工具层

| 职责 | 说明 |
|------|------|
| 协议 | JSON-RPC 2.0 over HTTP/SSE 或 stdio |
| 发布方 | Anthropic，2024 年 11 月，开放标准 |
| 解决什么 | AI agent 如何访问外部只读上下文 |
| Kuusi 用途 | 暴露**只读**工作区文件树与文件内容；**复用用户已有 MCP 配置**（项目 `.mcp.json` / `~/.claude.json`），不另造第三份配置 |

### Kuusi MCP Server 暴露的接口（只读）

MCP server 只承担**无状态只读上下文**。活动单元格 / 光标等**前端状态**，以及**插入**动作，
都不进 MCP——前者 Kuusi 前端自己就有，后者直接操作活着的 widget（见"内容插入逻辑"），
避免后端绕过前端写磁盘的冲突。

**Resources（AI 可读，全部只读）**：
```
kuusi://workspace/files          → 工作区文件树（受 exclude 过滤）
kuusi://workspace/file/{path}    → 读取具体文件内容（路径须在工作区内）
```

> 已废弃（移出 MCP，改由前端承担）：`notebook/active-cell`、`notebook/context`、
> `document/cursor`（前端状态，用 Kuusi 自己的 `notebookTracker`/`editorTracker` 读取）；
> `insert_notebook_cell`、`insert_markdown`（改为前端 [+] 对活动 widget 操作）。

### 对 Claude 订阅用户的意义

无需 API Key、无需 API Credit：`claude-agent-acp` 用用户的 Claude 订阅处理对话，Kuusi 自驱
ACP 并提供只读工作区上下文；回复由 Kuusi 自己渲染、插入由前端 [+] 执行：

```
用户在 Kuusi 聊天框输入问题
    ↓ Kuusi 经 `acp` 库 → claude-agent-acp（用户 Claude 订阅）
Claude 按需经 MCP 读 kuusi://workspace/files（只读）
Claude 流式生成回复
    ↓ Kuusi 流式渲染为块 + usage/权限控制面
    ↓ 写入工作目录（jsonl）热路径，时点打包为 .agent
用户点块级 [+] → Kuusi 前端把原始 Markdown 插入活动的 Notebook / Markdown
```

---

## 面板布局

### 入口方式

在 Kuusi 工具栏增加一个 **AI 图标按钮**（不占用视图切换槽位），点击切换浮动面板的显隐。面板不是独立 tab，而是覆盖在当前文档右侧的浮动层，文档与 AI 同屏可见。

### 面板尺寸

- 默认宽度：`380px`
- 最小宽度：`260px`，最大宽度：`600px`
- 左侧边缘可**拖拽调整宽度**（拖拽手柄，`cursor: ew-resize`）
- 高度跟随面板容器，面板内部滚动

### 面板结构（从上到下）

```
┌─────────────────────────────────────┐
│  Kuusi AI                    [×]    │  ← 标题栏 + 关闭按钮
├─────────────────────────────────────┤
│                                     │
│  [对话历史区，可滚动]               │
│                                     │
├─────────────────────────────────────┤
│ ⚙ usage: 窗口 73% · 1.2k tok · $0.03 │  ← usage 仪表（自管 ACP 回传）
│ 上下文  [1轮]──[3]──[10]──[全部]    │  ← 上下文滑杆
│ ┌─────────────────────────[发送]──┐ │
│ │ 输入问题...                     │ │  ← 输入框（可多行）
│ └─────────────────────────────────┘ │
└─────────────────────────────────────┘
```

> 自管 ACP 带来的**富控制面**是面板的一等内容（Jupyter AI 没有）：顶部/底部的
> **usage 仪表**（窗口占用 / token / 成本）、上下文与模型·模式旋钮、以及 agent 请求
> 动文件/执行命令时的**权限确认（带路径，可设白名单）**。数据均由 ACP 回传，详见
> "为什么自管 ACP"。

---

## 聊天界面设计

### 消息布局

- **用户消息**：右对齐气泡，背景色使用 JupyterLab 强调色（`--jp-brand-color1`）
- **AI 消息**：左对齐，无气泡，以**块列表**形式呈现（见下节）
- 时间戳：悬停时显示在消息旁

### [+] 插入按钮行为

- **悬停时才显示**（hover），不占用常态布局空间
- 按钮位于每个块的右上角
- 点击后：
  - 按钮变为短暂的 ✓（300ms 动画），随后恢复 [+]
  - 执行插入逻辑（见"内容插入逻辑"章节）
- 已插入的块不做额外标记（允许重复插入）

### 输入框

- `<textarea>` 自适应高度，最多展开 6 行，超出后内部滚动
- `Enter` 发送，`Shift+Enter` 换行
- 发送中状态：按钮变为停止图标，可中断流式响应

---

## AI 响应块系统

AI 返回的 Markdown 文本在前端按以下规则拆分为**块（Block）**，每块独立渲染和插入。

### 块类型

| 类型 | 识别规则 | 渲染方式 | 插入内容 |
|------|---------|---------|---------|
| `heading` | `#`、`##`、`###` 开头的行 | HTML 标题 | 原始 Markdown `# 文字` |
| `paragraph` | 普通文本段落（空行分隔） | Markdown 渲染 | 原始段落文本 |
| `code` | ` ```lang\n...\n``` ` 围栏代码块 | 语法高亮代码框 | 完整 ` ```lang\n...\n``` ` |
| `formula_block` | `$$\n...\n$$` 独行公式 | rendermime/MathJax 渲染（仅预览，不引 KaTeX） | 原始 `$$...$$` LaTeX |
| `formula_inline` | `$...$` 行内公式（归入段落） | 随段落渲染 | 归入段落文本 |
| `list` | `- ` / `* ` / `1. ` 开头的连续行 | Markdown 渲染 | 原始列表文本 |
| `blockquote` | `> ` 开头的连续行 | 引用样式 | 原始 `> ...` |

### 拆分策略

```
AI 原始响应文本
  → 按空行分段
  → 逐段识别块类型
  → 代码块 / 公式块跨越空行（完整匹配围栏）
  → 生成 Block[] 列表，顺序渲染
```

### 流式渲染

- ACP 流式回传时（agent 的 `session/update` 增量），最后一个块实时追加字符
- 块边界（如代码围栏 ` ``` `）确认后再渲染为对应类型
- 未完成的块以 `paragraph` 类型临时渲染，完成后替换

---

## 内容插入逻辑

### 判断当前活动文档类型

```
当前活动 widget
  ├── notebookTracker.currentWidget（Notebook）
  │     → 在当前活动单元格下方新建 Markdown 单元格
  │     → 内容填入块的原始 Markdown
  │     → 新单元格可拖拽（JupyterLab 原生支持）
  │     → 新建后自动选中该单元格（不自动进入编辑模式）
  │
  └── editorTracker.currentWidget（Markdown 文件）
        → 获取当前光标位置
        → 在光标处插入原始 Markdown 文本
        → 前后各加一个空行（段落分隔）
        → 插入后光标移至插入内容末尾
```

### 特殊处理

- **无活动文档时**：[+] 按钮点击后显示提示"请先打开一个 Notebook 或 Markdown 文件"（tooltip 形式，3s 后消失）
- **Notebook 插入位置**：如果当前活动单元格是最后一格，直接在末尾追加；否则插在活动单元格下方
- **代码块插入**：完整 ` ```python\n...\n``` `，保持语言标注

---

## 对话上下文控制

### 滑杆设计

面板底部（输入框上方）放置上下文档位滑杆：

```
上下文轮数：
[1轮] ──●──────────── [3轮] ────────────── [10轮] ──────── [全部]
```

- 4 个固定档位：`1`、`3`、`10`、`Infinity`（全部）
- 使用 Kuusi 现有 `numberSlider` 或类似离散滑杆组件
- 默认值：`3` 轮
- 滑杆值存入 `localStorage`（key: `kuusi-ai-context-turns`），跨会话保持

### 上下文注入与 usage

经 ACP 把 prompt 发给 agent 时，滑杆决定 Kuusi 注入多少**最近轮次**作为历史
（对应 ACP 的历史上限概念 `_acp_history_cap`）：
```
最近 N 轮历史（user/assistant 消息对）
+ 当前用户输入
```
agent 自身管理其上下文窗口与压缩（compaction），并经 ACP 回传**窗口占用 / token / 成本**，
Kuusi 据此显示 usage 仪表（见"为什么自管 ACP"）。因此 Kuusi **不**硬编码窗口大小、也不自行截断。

---

## `.chat` 导入格式（只读）

Kuusi 的**原生格式是 `.agent`**（ZIP 会话容器，见 `agent-specification.md`）。`.chat` 仅作为
**只读导入源**：打开或导入一个 Jupyter AI 的 `.chat` 时，Kuusi 解析其 `messages[]` 并映射到
`.agent` 的 `conversation.json`。Kuusi **不回写 `.chat`**——它背后是 Yjs/RTC 协同文档
（见"架构调研"），直接写磁盘会与协同房间冲突。工作区、关联文档等 Kuusi 专有状态存于
`.agent`，**不再注入 `.chat`**。下面的结构是 Kuusi 从 `.chat` 读取时所依据的字段。

### `.chat` 文件结构（导入时解析）

```json
{
  "messages": [
    {
      "id": "987fa34c-ad81-4da8-8212-358b776707fe",
      "body": "看下本论文的核心文献有哪些",
      "time": 1792578632.2172,
      "sender": "0a829a0ce7bd4e16b5c2d6f8ec230c71",
      "type": "msg",
      "raw_time": false,
      "metadata": {
        "web_client_id": "...",
        "to_persona": "jupyter-ai-personas::jupyter_ai_acp_client::ClaudeAcpPersona",
        "model": { "id": null, "settings": {} },
        "settings": {}
      }
    },
    {
      "id": "83a3ce1f-...",
      "body": "找到了 `literatures` 目录（含 `Core` 子目录）。现在读取论文的参考文献...",
      "time": 1792578650.19,
      "sender": "jupyter-ai-personas::jupyter_ai_acp_client::ClaudeAcpPersona",
      "type": "msg",
      "mentions": [],
      "raw_time": false
    },
    {
      "id": "1d8c0bb5-...",
      "body": "",
      "sender": "jupyter-ai-personas::jupyter_ai_acp_client::ClaudeAcpPersona",
      "metadata": {
        "tool_calls": [
          {
            "tool_call_id": "toolu_01DgDr...",
            "title": "find literatures -name \"*.pdf\" | sort",
            "kind": "execute",
            "status": "completed",
            "raw_input": { "command": "find ...", "description": "List all PDFs" },
            "raw_output": "/Users/.../literatures/AdrianShin2010.pdf\n..."
          }
        ]
      }
    }
  ]
}
```

### Kuusi 专有状态（存于 `.agent`，不写入 `.chat`）

以下字段是 Kuusi 的工作区 / 关联文档状态，保存在 `.agent` 里（建议
`environment/workspace.json` + `manifest.json`），从 `.chat` 导入时用默认值填充：

| 字段 | 类型 | 说明 | 在 `.agent` 中的位置 |
|------|------|------|------|
| `workspace.root` | `string` | 工作区根路径，相对于会话文件位置，默认 `"./"` | `environment/workspace.json` |
| `workspace.exclude` | `string[]` | glob 排除模式，默认 `[]` | `environment/workspace.json` |
| `associated_document` | `string \| null` | 当前关联文档的相对路径，无则 `null` | `manifest.json` 或 `environment/workspace.json` |

### 消息解析规则

| 字段 | 用途 |
|------|------|
| `sender` 含 `"jupyter-ai-personas"` | AI 消息 |
| `sender` 为 UUID hash | 用户消息 |
| `body` 非空 | 正文 Markdown，AI 消息拆分为块 |
| `body` 为空 + `metadata.tool_calls` | 工具调用消息，折叠卡片展示 |
| `metadata.tool_calls[].title` | 折叠标题 |
| `metadata.tool_calls[].raw_input/raw_output` | 展开后的详情 |

### 渲染策略

```
messages[]
  ├── 用户消息  → 右对齐气泡，显示 body 文本
  ├── AI 文本消息（body 非空）
  │     → 拆分为 Block[]
  │     → 每块渲染 + [+] 悬停按钮
  └── AI 工具调用消息（body 为空）
        → 折叠卡片，标题 = tool_calls[].title
        → 点击展开 raw_input / raw_output
```

### 互操作性

- **导入方向（支持）**：Jupyter AI 的 `.chat` → Kuusi 解析 `messages[]` 并转为 `.agent` 工作副本；缺失的 Kuusi 专有状态用默认值填充。
- **回写方向（不支持）**：Kuusi **不生成、不回写 `.chat`**（避免与其 Yjs/RTC 协同模型冲突）。确需交给 Jupyter AI 时，另行评估**一次性快照导出**，且为非实时动作。
- 消息字段到 `conversation.json` 的映射（`role`/`content.text`/`content.thinking`/`tool_calls`/`artifacts_refs`）见 `agent-specification.md`。

---

## Launcher 入口

JupyterLab Launcher 的 Kuusi 分区增加 **AI Chat** 按钮。

### 新建流程

1. 用户点击 Launcher 中的 **AI Chat**
2. 弹出对话框，输入框预填 `"Untitled Chat"`，已存在同名则自动追加序号（`Untitled Chat 2`、`Untitled Chat 3`…）
3. 确认后在**当前路径**下创建 `<name>.agent`，并在主区域打开 Kuusi Chat 视图

### 打开已有会话

- 双击 `.agent` 文件：用 Kuusi Chat 视图**原生**打开。
- 双击 `.chat` 文件：触发**只读导入**，转为 `.agent` 工作副本后打开（受 Default Openers 开关控制）。
- 全程不依赖、也不要求安装 Jupyter AI。

---

## 工作区（Safe Workspace）

### 默认行为

工作区根路径为 `.agent` 会话文件所在目录，包含该目录下所有文件。

### 配置 UI

Chat 视图顶部区域的工作区行，点击后展开**树形目录面板**：

```
工作区: Paper-LevFactor/  [编辑]
──────────────────────────────
☑ Paper-LevFactor/          ← 全选 / 全不选
  ☑ manuscript.tex
  ☑ README.md
  ☑ datasets/
    ☑ processed/
    ☐ raw/                  ← 用户手动排除
  ☐ private/                ← 整个目录排除
  ☑ literatures/
    ☑ Core/
──────────────────────────────
```

- 勾选状态写入 `.agent` 的 `environment/workspace.json` 的 `workspace.exclude`（转换为 glob 模式）
- 配置随 `.agent` 保存，每次打开自动恢复

---

## 关联文档（Associated Document）

### 设置方式

**不自动感知**。Chat 视图底部输入框上方有一个关联文档栏：

```
关联文档: [无]  [＋ 关联]
```

用户通过以下方式设置：
- 点击 **[＋ 关联]** 按钮，弹出文件选择器（仅显示工作区内文件）
- 从文件浏览器**拖拽**文件到关联文档栏

已关联后显示：

```
关联文档: [paper.ipynb  ×]
```

点击 `×` 解除关联，`.agent` 中的 `associated_document` 写回 `null`。

### 关联文档给 AI 的上下文

| 文件类型 | 发送内容 |
|---------|---------|
| `.ipynb` | 当前光标所在单元格内容 + 前后各 2 个单元格（共 5 个） |
| `.md` | 光标附近段落（前后各约 500 字符） |
| 其他 | 只发文件名和路径，不读取内容 |

### 内容粘贴到聊天框

用户也可以手动将内容拖入 / 粘贴到输入框，无需通过关联文档机制：

| 操作 | 结果 |
|------|------|
| 从 `.md` 复制文字，粘贴到输入框 | 直接插入为文本 |
| 从 Notebook 复制单元格，粘贴到输入框 | 插入为带语言标注的代码块（`\`\`\`python\n...\n\`\`\``） |
| 从 Notebook 拖拽单元格到输入框 | 同上 |

---

## 后端架构（自管 ACP，不依赖 Jupyter AI）

> 原则：**Kuusi 用官方 `acp` 库自驱 agent，自管会话 / 流式 / 权限 / usage；存储用自有
> `.agent`。** 不依赖 `jupyter_ai_acp_client` 的 persona 运行时、不依赖 `jupyterlab_chat`
> 的 YChat。后端新代码：一座 ACP 桥 + 一个只读 MCP server。

### 总体分工

| 组件 | 实现方式 | 职责 |
|------|---------|------|
| AI 对话 | **Kuusi 自驱 ACP（官方 `acp` 库）** | 服务端扩展 spawn `claude-agent-acp` 子进程；Kuusi 自管 `new_session`/`load_session`、流式 `session/update`、权限 `RequestPermission`、usage `UsageUpdate`、模式 `SessionMode`/`config_options`（免 API Key） |
| 对话存储 | **Kuusi 自有 `.agent`** | 解包工作目录（`conversation.jsonl` + `artifacts/`）热路径 → 时点原子打包为 `.agent` ZIP；`.chat` 只读导入 |
| 工作区上下文 | **Kuusi MCP Server（只读）** | 暴露文件树 + 读取文件；**复用用户已有 MCP 配置** |
| 前端状态（活动单元格 / 光标） | **前端** | Kuusi 自己的 `notebookTracker`/`editorTracker`，不依赖 `@jupyter/chat` |
| 插入 | **前端执行** | 对活着的 Notebook / Markdown widget 操作，不绕过前端写磁盘 |

### 自管 ACP 桥

前端（浏览器）起不了子进程，因此由 **Jupyter 服务端扩展** spawn `claude-agent-acp`，用官方
`acp` 库经 stdin/stdout 跑 JSON-RPC，并经 websocket 桥接到前端：

```
Kuusi 前端 ──(websocket)── Kuusi 服务端扩展 ──(ACP, `acp` 库, stdin/stdout)── claude-agent-acp
```

Kuusi 在桥上读写定义清楚的 ACP 消息（非逆向）：

- `session/new` / `session/load`：建/恢复会话，带 `cwd`（工作区根）与 `mcp_servers`
- `session/update`：流式增量 → 驱动块级渲染
- `RequestPermission`：agent 动文件/执行前的权限请求 → 驱动**权限面板**（带路径、可设白名单）
- `UsageUpdate` / `Usage`：窗口占用 / token / 成本 → 驱动 **usage 仪表**
- `SessionMode` / `config_options` + `session/set_config_option`：模型 / 模式旋钮

> 这座桥即"自管 ACP"要自己扛的核心成本（原 `BaseAcpPersona` 承担的那部分）；但建立在
> **带类型的官方 `acp` 库**之上，是读写协议字段，而非从零发明。换/加 agent（Gemini、Codex
> 等）只需改 `executable`。

### Kuusi MCP Server（只读）+ 复用用户已有配置

在 `jupyterlab_kuusi` Python 包中实现一个**只读** MCP server，经 `session/new(mcp_servers=...)`
传给 agent。**直接复用用户已有的 MCP 配置**（项目 `.mcp.json` / `~/.claude.json`），不再要求
用户维护第三份 `.jupyter/mcp_settings.json`；加载失败**显式报到前端**，不静默（对照"为什么
自管 ACP"里的 MCP 脑裂 bug）。

Resources：
- `kuusi://workspace/files`：工作区目录树，应用 `workspace.exclude` glob 过滤
- `kuusi://workspace/file/{path}`：读取工作区内指定文件（安全检查：路径须在工作区内）

> ⚠️ `active-cell` / `cursor` / `insert_*` **不进 MCP**：前端状态后端无从得知，直接写磁盘又
> 会与打开的 widget 冲突。读上下文用 Kuusi 自己的 tracker，插入用前端 [+] 逻辑。
> 导入别人分享的 `.agent` 时，其中 `environment/mcp_servers.json` 的命令按**不可信数据**处理，
> 绝不自动启动，须显式二次授权。

### 有 API Key 用户的直连（可选，远期）

第一版只走 ACP（免 Key）。若要支持直连，再设计一层薄 Provider 抽象（Anthropic / OpenAI），
按需安装；列为远期、按需再评估。

---

## 开放决策（待定事项）

> 记录动手前仍需拍板的决策，按"改起来的代价"分三档；括号内为**当前建议值**（默认采纳，除非另行推翻）。
> Tier A 影响代码骨架，应在第一行代码前锁定；Tier B 在 phase 2 前定；Tier C 为战略方向，现在表态、以后再做。

### Tier A — 动手前必须锁定

- **A1 产品边界与版本 ✅ 已定** — **同包**（现有 `jupyterlab-kuusi`）内一个**独立插件 `jupyterlab-kuusi:ai`，默认关闭**（沿用 `enabledViews` "测试中、默认关"模式）。不拆 sibling 包——spin-out 的退路由 **AC-1 的代码结构**保证，而非包边界；包要拆以后很便宜。代码版本随所在包；**`.agent` 的 `spec_version` 独立维护**（见 `agent-specification.md`）。
- **A2 核心与 JupyterLab 解耦 ✅ 已定** — **强制**，见下「架构约束 AC-1」。
- **A3 主 UI 模型 ✅ 已定** — 同一个 `KuusiChatWidget` 支持两种挂法，主模型 = **主区文档视图**（`.agent` 是文件，双击打开）；**侧栏模式**（边写文档边聊）作为派生，留到第二步。
- **A4 MVP 边界 / 首个可用版 ✅ 已定** — **不先做查看器**。首个可用版 = **竖切骨架**（极简 live agent + 块级 [+] + `.agent` 保存），由 **第 0 步 ACP spike** 开路，最大风险前置。首个**公开**版 = 骨架打磨到可日用后。详见"实现策略 / 路线图"。

### 架构约束 AC-1：核心层不得依赖 `@jupyterlab/*`

**约束（强制）**：会话**核心**——ACP 桥、块解析（`parseAIBlocks`）、`.agent` 读写与打包、
`.chat` 导入、usage/权限/模式的 ACP 协议解析——必须实现为**不 import 任何 `@jupyterlab/*`
或 `@lumino/*` 的纯模块**（仅依赖编辑器无关的库，如官方 `acp`、`marked`）。只有**视图层**
（Lumino widget、Contents API、`notebookTracker`/`editorTracker`、插入到活动文档）允许依赖
JupyterLab。

**理由**：这是"未来脱离 JupyterLab / 跨编辑器（VS Code、Electron 文档软件）"的唯一低成本退路
（对应决策 C1/C2）。现在遵守免费，事后拆分要重写。

**落地与强制**：
- **目录分层**：`src/ai/core/`（纯核心，editor-agnostic）与 `src/ai/view/`（JupyterLab 绑定）；
  Python 侧 ACP 桥同理独立于 server 扩展的 JupyterLab 粘合层。
- **单向依赖**：只允许 `view/ → core/`；禁止 `core/ → view/`、`core/ → @jupyterlab/*`、`core/ → @lumino/*`。
- **CI / lint 强制**：对 `src/ai/core/**` 加 ESLint `no-restricted-imports`（或一个小检查脚本）
  禁止上述 import，违反即 CI fail——把约束变成**自动门禁**，而非口头约定。
- **纯数据边界**：核心的输入/输出是纯数据（消息、`Block[]`、`.agent` 结构、ACP 事件），
  不持有任何 widget 句柄或 DOM 引用。

### Tier B — phase 2 前定

- **B1 Onboarding** — 建议：v1 **只支持 Claude**；`claude-agent-acp` 未装时**检测并引导**安装 + `claude /login`；多 agent（Gemini/Codex）later（换 `executable` 即可）。
- **B2 权限默认策略** — 建议：**工作区内读默认放行、写/执行逐次确认**，可升级为路径白名单；白名单存 **per-`.agent`**（可选全局）；导入的 `.agent` 内 `mcp_servers` 一律不自动启动。
- **B3 控制面细节 + 标准对齐** — 建议：usage / 模型 / 模式面板布局待设计；`usage`、`tool_calls` 字段**对齐 OTel GenAI 语义约定**命名（便于日后接遥测/eval）。

### Tier C — 战略（现在表态，以后再做）

> **关键澄清：脱离 Jupyter AI ≠ 脱离 JupyterLab。** 本项目要脱离的是 **Jupyter AI**（那个聊天
> 扩展的运行时与 `.chat`）——已定、对。但**不脱离 JupyterLab**：Kuusi AI 最大的差异化（把 AI
> 输出按块插进活着的 Notebook/Markdown 单元格）**本质上只在文档环境里成立**，独立聊天软件会丢掉
> 这个杀手锏。因此定位为"**JupyterLab 里最好的 AI 写作层**"，而非独立产品。

- **C1 是否独立成 Kuusi AI 产品 ✅ 已定** — **否（现在及可见的未来）**。作 Kuusi 模块蹭现成的发行渠道与文档集成；靠 AC-1 保留随时 spin-out 的退路，但**不围绕独立性规划**。
- **C2 脱离 JupyterLab / 跨编辑器 ✅ 已定** — **现在不做**。退路由 AC-1 保证；"插入到活动文档"本就编辑器特定，未来移植只重写视图层，核心复用。
- **C3 协作 / 多用户** — 建议：**v1 单人**；显式放弃"共享聊天"（已为此放弃 CRDT，学术单人写作是主场景）。
- **C4 `.agent` 开源 / 推广力度** — 建议：**低调**；服务自己 + 留标准对齐锚点（OTel / IETF VACR / ShareGPT 导出），不投入推广（会话文件格式这层目前无人胜出）。
- **C5 目标用户（ICP）** — 建议：锁定**学术单人写作**，UI / 功能优先 LaTeX、引用、文献上下文，而非泛化 coding。

---

## 实现策略：两步走（纯自管，不依赖 Jupyter AI）

### 为什么这样分

核心差异化 = **块级渲染 + [+] 插入 + 富控制面 + `.agent` 存储**。按"**最大风险前置**"组织：
ACP 桥是最大未知——先用 spike 证伪；再**竖切**一条端到端的最小可用线（含极简 live agent），
让自己当天就能用、同时验证"块级插入"这个产品风险；其余（控制面、`.chat` 导入、工作区）骨架
之后**逐层加厚**。全程**不依赖 Jupyter AI、不依赖 jupyterlab-chat**。

| | 第 0 步（ACP spike） | 第一步（竖切骨架 = 首个可用版） | 第二步（逐层加厚） |
|--|----------------|----------------|----------------|
| 目标 | 证伪最硬链路 | 端到端最小可用 | 补齐富功能 |
| 内容 | 服务端起 agent + 一次 prompt + 流式打印 | 极简 ACP 桥 + `KuusiChatWidget` + 块级 [+] + `.agent` 保存 | 控制面 + `.chat` 导入 + 工作区/关联文档 + 多 agent |
| 工作量 | 几天 | 1.5–2.5 周 | 2–3.5 周（可增量发布） |

> **为何不"先做查看器"**：纯查看器（无 agent）连自己都不会天天用，且把最大风险（ACP 桥）
> 推到最后。竖切骨架把**技术风险（ACP 通不通）+ 产品风险（块级插入好不好用）一起、尽早**
> 验证，且第一步做完你当天就能自己用（对应开放决策 A4）。
> 因为 Kuusi **自己拥有渲染器**，块级 [+] 是一等能力——不扒别人 DOM、不引 React/MUI；
> 早期"增强 jupyter-chat"方案里唯一的脆弱耦合在纯 B 下自然消失。

---

## 实现路线图

### 第 0 步：ACP spike（✅ 已通过，2026-10-23）

**目标**：确认"起 `claude-agent-acp` → `acp` 库 → 流式回传"这条链路通。

- [x] 用官方 `acp` 库 `spawn_agent_process` 起 `claude-agent-acp`（JSON-RPC over stdio）
- [x] `initialize`（protocol v1）→ `new_session` → 一次 `prompt`，`session_update` 流式打印
- [x] 确认**免 API Key**（走用户 Claude 订阅）、`cwd` 生效、`stop_reason=end_turn`
- [x] 产出：`spikes/acp/`（`acp_spike.py` + README，可丢弃 PoC）

> **前置闸门已解除**：最硬链路证实可行。关键 API 已摸清——Client 侧实现
> `session_update`（→ 块渲染）、`request_permission`（→ 权限面板）；Agent 侧调
> `initialize`/`new_session`/`prompt`。骨架（第一步）从 `spikes/acp/` 长出。

---

### 第一步：竖切骨架（首个可用版）

**目标**：一条端到端最小可用线——能和 Claude 对话、回复块级渲染、每块 [+] 插入活动文档、
存 `.agent`。**你当天就能自己用。**（对应开放决策 A3/A4）

#### 1.1 核心（遵守架构约束 AC-1：不依赖 `@jupyterlab/*`）

- [ ] 极简 ACP 桥（由第 0 步长出）：`session/new`（带 `cwd`）+ prompt + 流式 `session/update`；前端↔服务端 websocket
- [ ] `parseAIBlocks(markdown)`：用 `marked` 拆块（heading / paragraph / code / formula_block / list / blockquote）
- [ ] `.agent` 读写：解包工作目录（`conversation.jsonl` + `artifacts/`）热路径 → 保存时原子打包

#### 1.2 视图（view 层，绑 JupyterLab）

- [ ] `KuusiChatWidget`（Lumino，无 React），**主区文档视图**打开 `.agent`；输入框发送 / 中断
- [ ] 各块独立渲染（代码高亮、公式 rendermime/MathJax、**不引 KaTeX**），每块挂 [+]（hover 显示，点击短暂 ✓）
- [ ] 为 `.agent` 注册 `DocumentWidgetFactory`（ZIP 二进制，Contents API base64 往返）

#### 1.3 插入（view 层，对活着的 widget 操作）

- [ ] `notebookTracker` / `editorTracker` 判活动文档；Notebook 下方插 Markdown 单元格 / Markdown 光标处插入；无活动文档 tooltip
- [ ] 上下文抽取复用 `notebookMarkdownContext.ts`

#### 1.4 入口

- [ ] Launcher 加 **AI Chat**，新建 `<name>.agent`；`default-openers.json` 加 `.agent` 开关（**默认关**）

> 本步**砍掉、留到第二步**：富控制面、`.chat` 导入、工作区树、关联文档、侧栏模式、多 agent、主题/i18n 精修。

---

### 第二步：逐层加厚（骨架稳定后，可增量发布）

每项可独立开发、独立发布：

- [ ] **富控制面**：usage 仪表（`UsageUpdate`/`Usage`，持久化进 `.agent`）；上下文 / 模型 / 模式旋钮
      （`config_options` + `session/set_config_option`，滑杆复用 `numberSlider` 改离散档位）；
      权限面板（`RequestPermission` 显示路径 / 命令，allow-once / always / deny + 路径白名单持久化）
- [ ] **只读 MCP server + 复用用户配置**：`kuusi://workspace/files`、`.../file/{path}`（exclude + 路径安全）；
      经 `session/new(mcp_servers=...)` 传入；**复用用户已有 MCP 配置**，加载失败**显式报错**；导入 `.agent` 内 `mcp_servers` 不自动启动
- [ ] **`.chat` 只读导入**：解析 `messages[]` → `.agent` 工作副本（见"`.chat` 导入格式"）
- [ ] **工作区 / 关联文档**：工作区树（写 `environment/workspace.json`）；关联文档栏；选中内容粘入输入框
- [ ] **侧栏模式**：同一 `KuusiChatWidget` 作侧栏（边写文档边聊）
- [ ] **多 agent**：换 `executable`（Gemini / Codex…）；session 恢复（受 agent `load_session` 能力限制，诚实对待"可重放 vs 可续跑"）
- [ ] **打磨**：深色 / 浅色主题（[+] 样式用 `--kuusi-…` / `jp-Kuusi…`）、i18n、`schema/kuusi-ai.json`

> 纯 B 架构图与各 ACP 字段锚点见"后端架构 / 为什么自管 ACP"。有 API Key 直连留作远期
> （薄 Provider 抽象 Anthropic / OpenAI，按需安装）。
