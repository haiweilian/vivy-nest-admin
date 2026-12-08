# 企业级 Agent 集成计划与现状

记录日期：2026-11-25；最近更新：2026-12-07。独立 `vivy-ai` 服务迁移基线为 `9e037fc`（`feat: postgres`），迁移已提交。参考项目 aicreation 基于 `c1c25c1`。

当前实现以独立 AI 服务与已确认的聊天方案为准：**AI 业务在独立 NestJS 应用 `vivy-ai` 中使用 PostgreSQL，checkpoint 也使用现有 PostgreSQL 的官方 PostgresSaver；系统用户、角色、菜单与权限继续由 `vivy-system` 的 MySQL 管理。**

独立 AI 服务、模型管理、单 Agent 聊天和人机交互已落地。系统 MCP Server、AI MCP Client、登录日志和操作日志工具已接通，聊天已能通过图表技能展示结构化数据。下一阶段先在 `vivy-system` 建立可独立使用的在线文档模块，文档功能和首批内容验收后，再由 `vivy-ai` 拉取文档并接入检索。

总体目标是让企业用户通过自然语言查询项目业务数据、统计分析并生成报告，结合内部知识库 RAG 提供可核验的引用，通过业务 Skills 复用领域规则与任务流程，并通过 MCP 提供或组合受控业务能力。完整聊天是这些能力的运行入口，后续按下文阶段逐步接入。

## 2026-11-28：完整聊天实现记录

本轮仅实现 chat，现有 model 后端、API、页面和表单没有改动。聊天通过现有 `ModelService` 读取连接信息，在 `chat/runtime/model.ts` 内自行创建本轮模型实例。

- 后端已接入 `ChatModule`、会话/消息/Run 三表、个人资源授权、启用模型目录、SSE 与稳定 parts 协议。
- 已实现请求去重、会话互斥、停止、保留旧尝试的重试、部分保存、超时回收、成功 checkpoint 指针及迟到写入保护。
- 官方 PostgresSaver 使用 `ai_chat_checkpoint` schema，管理独立连接池；正常关闭先收尾在途运行，再关闭应用连接资源。
- 前端采用 Ant Design X、X SDK Provider 与 X Markdown，已实现历史、搜索、行内重命名、删除确认、选模、草稿隔离、滚动、正文复制、全局浮窗/收起及断流同步。
- 新增 `sql/postgres/zz-ai-chat.sql` 和 `sql/mysql/zz-ai-menu.sql`。本地已执行聊天增量和菜单，菜单重复执行不产生重复项，未重建模型表或改动普通角色授权。
- 新增依赖均在实际消费的 workspace：AI 使用 DeepAgents、LangChain/LangGraph、PostgresSaver 和 Zod；前端使用三个 Ant Design X 包和 Zod。新增服务、运行目录和四种 Run 状态用于已确认的流式执行与恢复职责。

本轮验证：AI 应用单元测试 **22/22**，隔离 PG 与 Redis db 15 的 AI HTTP/集成测试 **34/34**；其中聊天集成 15 项覆盖真实 SDK 多轮、工作文件、禁止委派、旧历史兼容、权限/属主、去重、停止/重试、软删除、应用关闭与重启、遗留回收。前后端构建、前端/测试类型检查、受影响文件 lint 已通过。

浏览器使用隔离 PG、模拟模型与登录夹具，完成多轮、工具/规划、选模、停止/重试、草稿隔离、重命名、浮窗/收起、刷新历史和正文复制。这轮隔离验收的范围为聊天基础功能，生产 Nginx 和真实模型下的完整浏览器流程仍需按发布范围验收。使用与初始化步骤见 [AI聊天](../back/business/ai-chat.md)。

### 2026-11-29：全局浮窗入口

用户要求沿用参考项目的右下角按钮与浮窗。聊天组件已迁移至 `vivy-react/src/chat/`，由登录布局挂载并按用户隔离；旧 pages 页面删除。保留参考的大圆角、细边框、紧凑历史、浅色用户气泡与圆角输入区，不提供停靠或定位模式切换。收起和后台页面切换不卸载会话，草稿、模型选择与流式回复保留；退出登录时清理连接。聊天菜单调整为 `ai:chat:use` 功能权限，保留原 ID 及角色关联。

### 全局聊天后续完善

前端代码按用户要求放入 `vivy-react/src/chat/`。`hooks/useConversations` 使用 X SDK 的 `useXConversations` 统一保存会话元数据、当前选择、访问标记与运行摘要；搜索结果仅保存 ID，消息仍由每段会话的 `useXChat` 管理。当前空会话未发送消息前禁止重复新建，头部和历史列表共用条件与同步请求锁。组件使用 `Chat`、`components/Message/Message` 等名称；组件样式分别维护，入口 `index.less` 仅保留全局浮窗与通用样式。正文、Markdown 与连续执行过程分别组织；长任务的思考、规划和文件调用可整体展开，文件内容单独预览，正文使用统一字号、列表、表格横向滚动及带复制的代码高亮。

### 后续调整：关闭子 agent

用户要求不启用子 agent。聊天运行层改用 LangChain `createAgent` 显式组装单一 Agent，继续复用 DeepAgents 的文件、摘要、工具消息修复和内容适配中间件；不再使用自动加入委派能力的 `createDeepAgent`。已删除 `subagent` 消息类型、委派事件转换、嵌套过程展示及对应功能测试，新增模型工具目录不含委派工具的验证。旧历史中的不受支持内容段在 API 读取时过滤，保留正文与正常工具记录。model 模块保持原样，后续阶段也不默认开启子 agent。

### 2026-12-05：日志工具、MCP 与图表技能

- `vivy-system` 已提供 MCP HTTP 入口。登录日志 `list_login_logs` 和操作日志 `list_oper_logs` 是只读分页工具，复用各自的业务 Service 和现有查询权限。
- `vivy-ai` 已通过 MCP Client 发现和调用系统工具，系统连接携带当前用户的登录 Token。资源、资源模板和提示词已有示例，AI 通过同一连接按需读取。
- Agent 已支持审批、询问和反馈续跑。图表渲染技能已接入运行时，模型在最终回复中输出图表数据，由聊天 Markdown 的图表块渲染。
- MCP 端到端测试覆盖示例工具、资源和提示词链路。

## 当前架构与完成状态

### 服务与数据分工

| 层次       | 当前实现或已确定方案                                    | 职责                                                                                 |
| ---------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 系统后端   | `vivy-modules/vivy-system`，9200，MySQL                 | 登录、权限、业务服务和 MCP Server，下阶段承载在线文档正文、目录与分享                |
| AI 后端    | `vivy-modules/vivy-ai`，9201，PostgreSQL                | 模型管理、聊天与 Run、图表技能和 MCP Client，第二步承载文档检索和索引相关数据        |
| 框架状态   | 官方 `@langchain/langgraph-checkpoint-postgres`，已接入 | 在现有 `vivy_ai` 库的独立 schema 保存 checkpoint、pending writes、规划和虚拟工作文件 |
| 登录态     | 两个应用共用 JWT 配置及同一 Redis db 0                  | AI 消费系统签发的登录态和角色/权限快照，不创建第二套账户体系                         |
| 前端与网关 | React/Umi；`/api/ai/*` 转发到 9201                      | 保持现有模型 API 路径和权限码；普通系统 API 继续转发到 9200                          |
| SQL        | `sql/mysql/` 与 `sql/postgres/`                         | 按数据库方言分别初始化；AI 业务表使用 `ai_` 前缀                                     |
| 检索       | AI 读取系统文档后实施                                   | 第二步确定 Embedding 模型和向量索引方案                                              |

前端请求 `/api/ai/models`，网关只移除 `/api` 后转为 AI 服务的 `/ai/models`。聊天继续使用同一分流规则，应用内路径为 `/ai/chat/*`。

### 已落地的迁移

- 新增独立 `vivy-ai` 应用、启动配置、健康检查、PG 连接、Swagger 和共享登录态接入。
- 模型模块、实体、API 和测试从系统应用迁入 `vivy-ai/src/modules/model/`；系统应用已移除 AI 模块及模型 SDK 依赖。
- `ai_model` 使用 PostgreSQL；交接记录模型数据已迁移 1 条并完成一致性核验，一次性迁移脚本已删除。
- 新增 `BaseTimePostgresEntity` 和 `BaseBusinessPostgresEntity`，时间列使用 `timestamp`；两份基类相互独立。
- 模型搜索使用 `ILIKE`，状态列使用 `varchar(1)`，密钥保持 `select: false` 和明确的管理响应字段。
- 前端开发代理和 Nginx 已添加 AI 分流；模型页面/API/权限码保持原样。
- 基础 PostgreSQL 容器、进程配置和分方言 SQL 目录已落地；`pg` 驱动保留在根依赖，与 TypeORM 驱动解析位置一致。

以上迁移代码已进入 `9e037fc`。交接记录迁移验证为单元测试 24/24、E2E 21/21、类型检查及两个后端构建通过；这些是既有验证记录，本次仅更新方案并验证文档。

### 当前缺口

| 项目              | 实际状态与后续处理                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| 模型管理          | CRUD、搜索/分页、启停和三类 Provider 连接测试已有；聊天目录已实现；复制不在本轮范围                           |
| 前端验证          | API 和代理路径已核对，真实浏览器的登录/模型管理流程尚未验收                                                   |
| 聊天与 checkpoint | ChatModule、三表、运行调用和 PostgresSaver 已实现；生产环境需按发布步骤初始化                                 |
| AI 操作日志       | 模型 `@Log` 只有元数据；AI 应用未注册操作日志拦截器，当前 `RpcLogService.add()` 只打印日志                    |
| 校验异常日志      | 公共 `ServiceExceptionFilter` 仍记录 `request.body`，可能含模型密钥；按用户要求保留为单独待办                 |
| 菜单与 SQL        | 初始化 SQL 已补 AI 助手与 AI 模型菜单及权限码，默认停用，需在菜单管理启用并授权；新增聊天业务表需 PG 增量 DDL |
| 在线文档与检索    | 先实现系统在线文档、在线编辑及分享，再接入 AI 文档拉取、检索与引用                                            |

### 必须沿用的约束

1. 使用基础 PostgreSQL，镜像为 `postgres:17`；不引入 pgvector。
2. PostgreSQL SQL 目录固定为 `sql/postgres`，系统 SQL 在 `sql/mysql`。
3. 不修改 `vivy-common/vivy-common-core`，不修改系统应用的 `src/config/config*.yaml`；AI 配置与现有系统 JWT/Redis 登录态保持一致。
4. PG 只存 AI 数据；不在 AI 库重建 `sys_user`、`sys_role`、`sys_menu`，也不建立跨库用户外键。
5. 已完成的模型迁移不重复执行，不重新添加一次性迁移脚本，不回退现有迁移代码、数据或暂存状态。
6. 模型配置继续只保存连接信息。密钥加解密、运行参数、`configVersion` 和通用模型工厂已取消，聊天调用方自行设置参数。
7. 聊天代码集中在独立 AI 应用的 `src/modules/chat/`，前端使用 `src/chat/` 与 `src/apis/ai/chat/`，由登录布局挂载。
8. 用户补充要求保持写好的 model 原样；本轮仅实现 chat 及其必要依赖、菜单、SQL、前端与文档接入。

## 完整聊天功能与 UI

### 本期功能清单

| 功能             | 具体功能点                                                        | 验收重点                                                      |
| ---------------- | ----------------------------------------------------------------- | ------------------------------------------------------------- |
| 入口与授权       | 登录后进入 AI 聊天菜单，沿用动态路由、Access 和后端权限           | 允许和拒绝路径均有效，历史和 Run 只属于当前用户               |
| 模型目录         | 仅展示启用且受支持模型；发送时再次核验状态                        | 密钥/服务地址留在后端；无模型提示和失效回退                   |
| 模型复制（后续） | 预填非敏感配置，重新输入密钥，复用新增 API                        | 不新增无必要的复制后端接口，不回显原密钥                      |
| 会话管理         | 新建、列表、搜索、切换、行内重命名、确认删除、读取历史            | 草稿/选模独立；运行会话先停止再软删除                         |
| 输入与草稿       | Markdown 输入、Enter 发送、Shift+Enter 换行、中文输入法、提交状态 | 未提交草稿按会话保留；创建/连接阶段正确锁定操作               |
| 多轮对话         | 一个内置 DeepAgent，中文流式回复和上下文继续                      | 后端真实调用模型，跨 Provider 历史按请求副本适配              |
| 消息与过程       | 有序 `text/reasoning/tool/todos` parts                            | 实时、最终快照和历史顺序一致，只展示公开 reasoning            |
| 框架能力         | 任务规划、会话虚拟工作文件与工具结果展示                          | 工作文件在 checkpoint 中保留，工具结果与正文分别展示          |
| 停止与重试       | 服务端取消、部分回复保留；最近失败/取消回复重试                   | 新 Run 和助手消息，复用原用户消息，保留旧尝试                 |
| 持久化与恢复     | PG 会话/消息/Run 和独立 checkpoint schema                         | 重启后恢复已提交历史、工作文件和成功上下文，遗留 Run 正确收尾 |
| 运行一致性       | 请求幂等、会话行锁、运行互斥、部分保存、超时、迟到事件隔离        | 重复请求不重复执行，停止/失败不推进成功起点                   |
| 页面体验         | 欢迎/加载/错误/等待状态、复制正文、滚动、回到最新、窄屏与主题     | 登录到真实多轮对话的完整浏览器流程可用                        |

聊天已接入规划、虚拟工作文件、系统日志查询和图表展示。知识库检索和带来源的报告按阶段接入。

### 参考 UI 与交互基线

本次重新对照参考的 `index.tsx`、`index.css`、`components/header.tsx`、`history.tsx`、`message.tsx`、`prompts/`、`controls/` 与 `messages/`。保留其三段式布局、紧凑控件和有序执行过程，使用 Ant Design X 与当前项目主题实现。

| 区域     | 参考样式与行为                                                                  | Vivy 适配                                                                               |
| -------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 面板骨架 | 固定头部、独立消息滚动区、固定输入区；大圆角、细边框、柔和阴影                  | 登录布局全局挂载 `chat`，沿用当前 Ant Design 主题                                       |
| 面板模式 | 右下悬浮、右侧停靠、收起后保留运行；参考悬浮宽约 420px，高不超过 640px/容器 82% | 只保留固定右下角浮窗与收起，不提供定位模式切换；适配窄屏                                |
| 头部历史 | 当前标题打开历史 Popover；搜索、截断标题、日期、当前项高亮                      | 头部入口打开紧凑历史列表；编辑/删除在悬停或聚焦时出现，触屏直接可操作                   |
| 历史编辑 | 原行重命名，Enter 保存、Esc 取消；失败保留输入；删除需确认                      | 对应会话 API 和现有消息反馈；运行中的会话需先停止再删除，后端软删除                     |
| 用户消息 | 右对齐、浅色圆角气泡、宽度受限                                                  | `Bubble` 保留方向、间距和浅色视觉                                                       |
| 助手消息 | 左对齐、正文展开；思考、规划、工具按出现顺序穿插                                | `Bubble` 自定义 parts 渲染；正文用 X Markdown，执行过程用紧凑的折叠行                   |
| 执行过程 | 思考摘要与耗时；工具参数/输出/结构化结果可展开；成功规划调用由任务列表展示      | 公开 reasoning 才显示详情；统一运行/成功/失败/停止状态，工具 Summary/Details 按名称注册 |
| 输入控件 | 圆角输入框，左侧单图标模型菜单与 Tooltip，右侧发送/停止；输入高度随内容增长     | 使用 Sender 扩展区域和 Dropdown，保留 Enter/Shift+Enter、输入法与提交状态规则           |
| 消息滚动 | 跟随底部；上翻阅读暂停跟随；按钮回到最新；切换会话回到最新                      | 保留阅读位置、流式跟随与切换规则                                                        |
| 页面状态 | 欢迎、历史、加载、错误、等待互斥；复制只取正文                                  | 空状态和推荐问题换成后台业务文案，复制/重试/重新加载保留参考行为                        |

默认入口是登录后任意后台页面右下角的“AI助手”按钮，点击打开浮窗；不新增 pages 页面，不提供定位模式切换。参考的 shadcn、Tiptap、Zustand 具体依赖按当前 Ant Design X、Umi 与项目组件替换，功能、职责和运行语义保留。

### 前端职责与消息协议

全局组件入口负责初始化、操作条件和界面组装。历史、消息、输入、控制区和工具结果组件按参考职责拆分，保留 `components/Message/`、输入区和按工具名称注册 Summary/Details 的扩展方式。

面板/会话列表、模型目录、会话运行分职责管理；使用 Umi 现有请求机制、hooks 和 X SDK 适配。消息由 X SDK 维护，协调层保存会话选择、草稿、Run 和连接身份，通过 Provider 更新消息，不同时维护第二份完整消息集合。

### 参考消息格式与 Ant Design X 的对应

已对照参考模块的 `schemas.ts`/`state.ts`、Ant Design X 文档，以及 npm `@ant-design/x-sdk@2.10.0` 的类型声明。**结构上可以对齐，业务消息和 SSE 协议可以保留；需要前端 Provider、运行协调与内容渲染适配。** 当前已完成 Provider、协调层和渲染接入与隔离浏览器验证。

X SDK 的 `ChatMessage` 是可自定义的泛型，可以保留 `AgentMessage` 的 `id`、`role`、`parts`、`runId` 等信息；SDK 在它外面包装 `MessageInfo`，包含 SDK 自己的 `id`、`message` 和请求 `status`。Bubble 支持对象内容和 `contentRender`，可在同一条消息中按原顺序渲染全部 parts。

推荐接入关系：

```text
业务 AgentMessage / SSE 事件
  → SSE 解码与 Schema 校验
  → AgentChatProvider + 会话/Run 协调
  → useXChat 的 MessageInfo<AgentMessage>
  → Bubble.List 的 key、role、content、status
  → AgentMessageParts 按 part.id 和 type 渲染
```

| 参考格式         | Ant Design X 对应                               | 适配内容                                                                                    |
| ---------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `Conversation`   | `Conversations`、`conversationKey`              | 服务端会话 ID 映射为会话 key，标题与操作接现有业务 API                                      |
| `AgentMessage`   | `MessageInfo<AgentMessage>`、`Bubble.List` item | SDK 外层 ID 与业务 message.id 分开；role 可将 assistant 映射为 ai；content 保留业务消息对象 |
| `text` part      | `XMarkdown`                                     | 渲染当前文本段，按业务流状态控制 streaming                                                  |
| `reasoning` part | `Think` 与自定义内容                            | 显示模型公开提供的内容、等待与耗时                                                          |
| `tool` part      | `ThoughtChain` + 工具结果组件                   | 状态、参数、输出与 artifact；复用按工具名称注册 renderer 的设计                             |
| `todos` part     | `ThoughtChain` 或任务列表                       | 将 pending/in_progress/completed 映射为展示状态                                             |
| `question` part  | Bot 消息的询问状态、输入区的询问卡片            | 逐题填写，提交后回到同一条助手消息                                                          |
| `approval` part  | Bot 消息的审批状态、输入区的审批卡片            | 等待时替换 Sender，决定提交后回到同一条助手消息                                             |

Provider 继承 `AbstractChatProvider`，实现请求参数、本地用户消息、响应消息的转换。正文和 part 快照可以借鉴 `applyAgentEvent` 中按 messageId/partId 更新的纯逻辑。SDK 的 `parser` 可生成展示数据，或直接使用 Bubble 的 `contentRender` 分派 parts；业务 Run 与会话元数据由运行协调层管理。

接入时保留以下语义：

1. **消息身份**：SDK `MessageInfo.id` 与业务 `AgentMessage.id` 不混用。`run.started` 将本地用户消息和助手占位绑定到服务端 ID，流中保持 SDK 管理 ID 稳定；历史与最终快照按业务 ID 去重，防止重复消息。
2. **事件与运行状态**：`run.started` 同时包含 Run 和两条消息，`run.finished` 还包含会话信息；Provider 的 `transformMessage` 每次返回一条消息，这两类事件需要协调层同步其他对象。文本增量和 part 快照保持原有协议。
3. **展示状态与业务终态**：SDK 的 loading/updating/success/error/abort 描述请求和展示；业务仍保留 running/completed/failed/cancelled。助手消息的 complete、failed、cancelled 分别映射为展示 success、error、abort，streaming 按是否已有内容显示 loading/updating；已确认用户消息可使用 local。展示以业务终态为准，HTTP/SSE 正常结束不代表 Run 成功，缺少 `run.finished` 时进入同步恢复。
4. **停止**：Sender 停止入口调用业务 cancel API，保留流等待最终快照。X SDK 的 `abort()` 负责中断前端请求，按断连/清理语义单独使用；Run 取消仍由后端执行与收尾。
5. **重试**：参考实现创建新 Run 和新助手消息，保留旧尝试。SDK 的 `onReload()` 是更新指定消息的重新生成入口，需要封装为业务重试操作，避免覆盖旧尝试或重复添加原用户消息。
6. **混合内容与动画**：对象内容中的文本、工具、规划和卡片逐段渲染。Bubble 自带打字动画主要面向字符串；对象形式的 parts 用 XMarkdown 和具体内容组件处理流式变化，不假定自动获得整条消息的打字效果。

实施与验收至少验证本地占位与服务端消息去重、同会话的多 part 顺序、切换会话后的事件归属、正常断流与业务失败/取消的区别、终态快照、保留旧尝试的重试、公开 reasoning 和工具 artifact 展示。此处确定的是适配方向，不是已经完成接口联调。

## 独立 AI 应用的模块与数据设计

### 模块位置与 Nest 职责

`model` 和 `chat` 已实现，MCP Client 与图表技能位于 `chat` 内。AI 文档检索模块安排在第二步。

```text
vivy-modules/vivy-ai/src/
  base/entities/                    两份已有 PG 基类
  modules/
    model/                          模型连接管理与测试（已有）
    chat/
      chat.module.ts                Provider/Controller/Repository 注册
      chat.controller.ts            会话、运行、模型目录与流入口
      chat.service.ts               会话管理、历史与归属校验
      chat-run.service.ts           运行准备、查询、事务写入、取消与回收
      chat-stream.service.ts        执行/回放、SSE、超时和收尾
      chat-checkpoint.service.ts    PostgresSaver 与连接池生命周期
      dto/                          请求校验
      entities/                     Session、Message、Run
      runtime/                      Agent、模型调用和业务协议适配
      tools/                        AI 本地工具
      mcp/                          MCP Client、工具发现、资源和提示词读取
      skills/                       Agent 技能，已接入图表渲染
    knowledge/                      第二步拉取系统文档、索引和检索

vivy-react/src/pages/ai/model/       模型管理（已有）
vivy-react/src/chat/     全局悬浮入口、协调层与功能组件
vivy-react/src/apis/ai/model/        模型 API 和类型（已有）
vivy-react/src/apis/ai/chat/         聊天 API、类型和流请求适配
```

| 职责                  | Nest 适配                                                                    |
| --------------------- | ---------------------------------------------------------------------------- |
| Controller            | DTO、SecurityContext、权限、AjaxResult 和 SSE 入口，保持当前 Controller 风格 |
| ChatService           | 会话管理、历史、软删除与属主检查，使用 TypeORM Repository/QueryBuilder       |
| ChatRunService        | 准备/查询/写入/回收分工，处理幂等、会话锁、消息序号、重试和终态事务          |
| ChatStreamService     | Agent 执行/回放、流事件、心跳、超时、取消检测、部分保存和可靠收尾            |
| ChatCheckpointService | 初始化 PostgresSaver，管理 `pg.Pool`、schema 和关闭连接，由执行服务消费      |
| 模型调用              | 复用 ModelModule/ModelService，聊天运行层设置 SDK 参数并适配三种 Provider    |
| 纯运行逻辑            | `chat/runtime/` 保存 Agent 组装、模型历史副本适配、parts 与事件转换          |
| 业务工具              | AI 本地工具随 Agent 组装，系统业务工具由 MCP Client 发现和调用               |

ChatModule 导入已有模型模块和三类 AI 业务实体，通过构造器注入 Service；检查 imports/providers/exports，保持运行时 DI 导入、NodeNext/ESM 与本地 `.js` 扩展名。Controller、Entity、DTO、中文注释及响应沿用已有模型和岗位模块，不增加没有消费方的装饰器或抽象。

### 业务表与框架状态

| 存储           | 拟议对象                          | 内容                                                                            |
| -------------- | --------------------------------- | ------------------------------------------------------------------------------- |
| PG 业务表      | `ai_model`（已有）                | 连接信息、启停和审计字段                                                        |
| PG 业务表      | `ai_chat_session` / AiChatSession | 属主、标题、软删除、最近消息时间、最后成功 checkpoint 引用                      |
| PG 业务表      | `ai_chat_message` / AiChatMessage | 会话/Run 关联、角色、序号、有序 parts、状态和错误                               |
| PG 业务表      | `ai_chat_run` / AiChatRun         | 请求 ID、模型 ID、原输入/回复关联、尝试状态、取消、时间、用量和 checkpoint 起点 |
| PG 框架 schema | `ai_chat_checkpoint`（拟议）      | Saver 管理的 checkpoint、blob、pending writes 与迁移版本                        |

参考的 Conversation 在本项目对应 Session，会话、消息和一次尝试仍分表。业务表按 `ai_` 命名；框架表采用官方 Saver 固定表结构，通过独立 schema 隔离。

- PG 实体复用已有 BaseTimePostgresEntity 或 BaseBusinessPostgresEntity。两份基类相互独立；新实体使用 `timestamp` 时间列和项目已有日期转换，不继承公共 MySQL 时间实体。
- 请求字段的 Entity 校验、简单 mapped types DTO、审计字段写入和显式响应类型保持当前约定。
- AI 资源 ID 优先沿用模型的字符串 ID 方式；系统用户/部门 ID 按已有登录契约保存逻辑引用，不在本任务启动全仓 ID 迁移。参见 [BIGINT ID 评估](./bigint-id-review.md)。
- PG 使用 JSONB 保存业务 parts 和必要的结构化上下文；checkpoint 序列化继续由 Saver 处理。
- 查询和更新均结合会话/Run 属主，用户 ID 从可信登录态取得；不接受前端自报身份替代授权。
- 发送、重试、审批、停止与删除会话使用同一会话行锁。PG 部分唯一索引约束同会话最多一条 `running` 或仍有 `interrupt` 的运行。
- 一期 Run 记录模型 ID 和必要执行信息；新尝试读取当前配置，已启动尝试保留本轮模型实例。详细非敏感型号快照按后续实际追溯需要增加。
- 删除模型时保持历史消息和尝试，模型引用可置空；删除会话前检查运行状态，软删除不覆盖执行中的写入。

### PG 基类、SQL 和初始化

现有 [AI 初始化 SQL](../../sql/postgres/vivy-ai.sql) 已创建模型表。该文件包含 `DROP TABLE`，用于新库初始化；增加聊天不能在已有模型库重新执行它来重建数据。

新安装初始化和已有库增量升级分别安排，DDL 按方言留在既有 SQL 目录。PG 增量只新增聊天对象、索引和约束；系统 MySQL 只增加实际需要的菜单/权限数据。实施时同步处理 Docker 初始化顺序和可重复升级，已完成的模型数据迁移不重跑。

## PostgreSQL checkpoint 与运行生命周期

### PostgresSaver 的部署和职责

使用官方 `@langchain/langgraph-checkpoint-postgres`，连接现有 `vivy_ai` 库，拟以 `ai_chat_checkpoint` 为 schema。参考 `runtime/checkpointer.ts` 的独立 schema、并发共享初始化和初始化失败重试方式，迁为 Nest Provider。

- ChatCheckpointService 管理 Saver 初始化、连接可用性和应用关闭时的连接释放。按 Saver 版本执行 `setup()` 并核对其迁移，生产所需 DDL 权限与发布步骤明确记录。
- 连接参数复用 AI 应用的 PG 配置。TypeORM 和 Saver 的连接池分别管理；可以共用数据库配置，不能直接假定可复用 TypeORM 私有连接池。
- 官方框架表保存 thread/namespace、checkpoint 版本、消息/渠道状态和 pending writes，覆盖规划、工作文件与多步骤执行状态。
- thread 与会话在服务端建立映射，选择成功起点时使用已提交的明确 checkpoint ID；失败分支不能因它是“最新记录”而被下一轮采用。
- 虚拟工作文件属于会话框架状态，宿主文件、业务附件与长期记忆通过后续能力单独接入。
- 现有根依赖 `pg` 保持位置，新增 DeepAgents/LangGraph/checkpoint 包加入 `vivy-ai`；UI 三个 X 包加入 `vivy-react`。

业务历史用于页面列表、名称编辑和结果展示，框架状态用于执行继续与恢复。它们位于同一 PG 数据库，但由 TypeORM 和 Saver 分别写入，默认不在同一事务。

### 完整运行顺序与交互

1. 用户选择会话和模型，提交时确定本次输入、目标和请求 ID。创建/连接阶段锁定提交相关操作，各会话的草稿和选择独立。
2. AI Controller 经过共享 JWT/Redis 登录态与权限检查；服务端读取模型状态、验证会话/重试目标归属和可执行性。
3. PG 事务先锁会话，再做锁内幂等查询、运行槽与重试位置检查、序号分配，创建用户消息、助手占位和 Run。事务提交后调用模型，执行期间不持有长事务。
4. `run.started` 绑定业务 ID 并确认启动。前端清空已提交草稿，允许编辑下一轮、切换模型和查看其他会话；当前会话新发送仍等待本轮结束，选模仅影响下一轮。
5. 框架流通过统一适配转换为有序 parts 和业务事件，增量批处理、部分结果保存和 SSE 心跳按真实负载验证。公开 reasoning 才有展开详情，工具/规划状态分别展示。
6. 停止提交服务端取消意图，保留 SSE 接收最终快照；前端断连、取消与业务成功分别处理。部分回复保留，错误或停止后所有运行状态正确收尾。
7. 用户重试只针对最近失败/取消回复，复用原用户消息和原轮次上下文，新增 Run 和助手消息。相同请求重放读取原尝试快照，不重新调用模型。
8. 成功收尾先确认本轮根图 checkpoint 已保存，再在业务事务中提交最终消息、Run 和成功 checkpoint 指针；已提交的停止意图参与终态裁定，旧执行器不能覆盖已结束运行。
9. 如果 checkpoint 保存或业务终态提交失败，不推进成功指针；后续读取基于已提交状态与明确起点同步，不能仅因流结束判定成功。
10. 收起面板、切换会话和查看历史保留原运行；离开宿主或退出登录释放连接，迟到事件不能写入新的会话环境。
11. 断流后保留部分回复并提供重新加载；服务端回收超时和异常遗留 Run。重启后可读已提交历史，从最后成功上下文继续，并保留工作文件。
12. 一期执行依附发送连接，但支持刷新与断线后接回（见下节）。脱离连接的后台执行、事件日志和跨实例游标订阅仍属后续阶段，不能把续流描述成重启后自动执行未完成任务。

### 流式续接与断线重连

原始实现把 SSE 直接写在本次 POST 的响应对象上，连接一断就 `abort`，刷新等同于停止，页面没有可接的流。现在的做法是把「一次响应」改成「一条可以被重新加入的运行」。

| 动作 | 接口                                            | 说明                                                 |
| ---- | ----------------------------------------------- | ---------------------------------------------------- |
| 发送 | `POST /ai/chat/sessions/:id/runs`               | 新建运行，响应本身就是第一条连接                     |
| 接回 | `POST /ai/chat/sessions/:id/runs/:runId/resume` | 挂到已有运行上，先补快照再接增量；已结束的只回放终态 |
| 停止 | `POST /ai/chat/sessions/:id/runs/:runId/cancel` | 只提交取消意图，连接继续等终态                       |
| 重试 | `POST /ai/chat/sessions/:id/runs/:runId/retry`  | 新建运行并复用原用户消息                             |

服务端用 `channels: Map<runId, RunChannel>` 登记运行，每个 `RunChannel` 持有中止器、内容协议、首帧快照和 `subscribers` 连接集合。`emit` 从写单个响应改为广播给集合内的全部连接。

三条约定：

- **首帧补快照**：接入时先发 `run.started`，再按顺序补发当前全部 `message.part`，之后才是增量。断开期间生成的内容由这次补发补齐，不从断开处继续算。
- **重放幂等**：`message.part` 是完整快照并按 `part.id` 覆盖，只有 `text.delta` / `reasoning.delta` 累加，所以重复订阅同一运行不会产生重复内容。新增内容段类型时必须保持「快照覆盖 + 增量累加」这条规则。
- **断连宽限**：最后一条连接断开后才开始 15 秒计时（`CHAT_RESUME_GRACE_MS`），期间有连接接入即取消；到期仍无人接收才 `abort`，按取消收尾并落库。只要还有一条连接在，运行就不受其他连接断开影响。

`resume` 是读取入口，给已有运行挂一条连接或回放已保存的快照。发送、重试、续流和提交反馈共用 `XRequest` 的 POST + SSE。Provider 用 `retryRunId`、`resumeRunId` 或 `respondRunId` 选择地址，分帧、消息累积和错误处理沿用同一套实现。

前端用 `useXChat` 的 `onReload` 接回，把流写回已存在的那条助手消息，不新增气泡；`requestPlaceholder` 沿用消息自身内容，首帧快照到达前不会闪空。发出前记下 `runId`，失败不回退重试、也不自动重连；接不回来就保留服务端快照，界面回落到「上次回复尚未收尾，可停止或重新加载」，由用户决定重新加载还是停止。

开发环境还需注意链路差异：umi dev 代理（`http-proxy-middleware`）默认不会把客户端断连传给上游，导致「刷新后仍在跑」的假象。`vivy-react/config/proxy.ts` 对 `/api/ai/` 增加了 `onProxyRes`，在响应被提前关闭时销毁上游连接，使本地行为与生产 Nginx（`proxy_ignore_client_abort off`）一致。

### 工具审批与询问

- Agent 使用 LangChain 内置人机交互中间件，`interruptMode` 为 `per_call`。`delete` 暂停等待通过或拒绝，`ask_user` 暂停等待用户回答，一次询问可包含多道题。包含这两种工具中任一种的模型轮次只执行原调用顺序中的第一个工具，其余补「本轮未执行」的工具结果，交由模型重新发起。
- `POST /ai/chat/sessions/:id/runs/:runId/respond` 继续原运行和助手消息。审批提交 `{"decisions":[{"id":"审批内容段 ID","decision":"approve"}]}`，一次提交一个决定，支持 `approve` 和 `reject`。询问提交 `{"answers":[{"id":"问题 ID","content":"答案"}]}`，一次提交当前询问的全部答案。请求体只提交 `decisions` 或 `answers` 其中一种，服务端按原助手消息中等待中的内容段决定走哪条分支。
- 中断时记录 `completed` 运行和 `complete` 助手消息，消息段的题目、答案与审批结果保存在 `ai_chat_message.parts`，前端按 `status === 'waiting'` 的内容段切换输入区卡片，运行本身不额外下发交互类型。
- `ai_chat_run.interrupt` 保留当前检查点与中断 ID，存在中断现场时拦截发送、重试和删除会话。继续使用 [初始化 SQL](../../sql/postgres/vivy-ai.sql) 中的表结构。

### 多连接与多端接收

广播模型带来的直接结果是同一条运行可以被多个地方同时接收。两个标签页或两台设备各自加载后，只要 `run.status` 仍是 `running` 且本地存在对应消息，就会各自发起一次 `/resume`，服务端把它们加进同一个 `subscribers` 集合，后续增量同时下发。晚接入的连接先拿到完整快照，与早接入的连接从同一时刻起收到相同的增量；任意一端断开只影响自己，其余连接继续收到 `run.finished`。

三点说明：

- **只共享接收，不共享发现**：另一端在发起新运行之前就已打开页面时，它的 `run` 仍是旧终态，接回不会触发，也没有轮询或推送，因此看不到新建的消息和运行，需要重新加载后才能对齐。
- **写操作由服务端运行槽串行化，不靠前端互斥**：两端同时发送时，后到的请求在会话行锁上排队，随后拿到「当前会话正在回复」的提示。同一个会话不会并行两条运行，不同会话之间互不影响。
- **不跨实例**：`channels` 是进程内 Map。多副本部署或进程重启后，`resume` 只能回放终态；请求落到没有该运行 channel 的实例时 `replay` 返回空，前端保留已保存内容并维持「尚未收尾」状态。跨实例逐字续流需要把广播换成 Redis pub/sub，属于部署形态确定后再做的事。

接回期间该端 `isRequesting` 为真，发送会被 `busy` 拦截，因此一端在接收长回复时不能同时发起新消息。

## API、鉴权与跨服务边界

### 已有模型 API

模型路径、AjaxResult 和权限码保持迁移前契约，前端模型调用代码继续使用现有 API：

| 操作                          | 接口                        | 权限              |
| ----------------------------- | --------------------------- | ----------------- |
| 分页、搜索、Provider/状态筛选 | `GET /ai/models`            | `ai:model:list`   |
| 编辑初始化                    | `GET /ai/models/:id`        | `ai:model:query`  |
| 新增配置                      | `POST /ai/models`           | `ai:model:add`    |
| 修改配置或更换密钥            | `PUT /ai/models/:id`        | `ai:model:update` |
| 启停配置                      | `PUT /ai/models/:id/status` | `ai:model:update` |
| 删除配置                      | `DELETE /ai/models/:id`     | `ai:model:delete` |
| 测试已保存的连接              | `POST /ai/models/:id/test`  | `ai:model:test`   |

管理页面使用 ProTable/DrawerForm、字典、useRequest 和权限按钮。模型列表/详情仅返回 `hasCredential`，编辑省略密钥或传 null 时保留原值，空字符串拒绝。待补齐的复制功能使用新增表单，密钥重新输入。

ModelService.find() 是服务端连接读取入口，本身不检查启用状态；聊天新运行再次验证状态和允许的 Provider。连接测试允许停用模型，三类 SDK 使用固定小请求测试文本流或工具调用，返回耗时、用量与分类错误。

### 已实现的聊天 API

以下为当前契约，客户端路径在表中路径前增加 `/api`，经已有分流进入 AI 应用：

| 操作         | AI 应用路径                                      | 响应                        |
| ------------ | ------------------------------------------------ | --------------------------- |
| 聊天模型目录 | `GET /ai/chat/models`                            | 启用模型的展示字段          |
| 会话列表     | `GET /ai/chat/sessions`                          | 当前用户会话                |
| 创建会话     | `POST /ai/chat/sessions`                         | 新会话                      |
| 名称修改     | `PUT /ai/chat/sessions/:id`                      | 更新后的标题/会话           |
| 软删除会话   | `DELETE /ai/chat/sessions/:id`                   | 操作结果，运行中拒绝        |
| 消息与状态   | `GET /ai/chat/sessions/:id/messages`             | 业务消息、active/latest Run |
| 发送         | `POST /ai/chat/sessions/:id/runs`                | Run 的 SSE                  |
| 重试         | `POST /ai/chat/sessions/:id/runs/:runId/retry`   | 新尝试的 SSE                |
| 停止         | `POST /ai/chat/sessions/:id/runs/:runId/cancel`  | 已接受的取消意图            |
| 续流         | `POST /ai/chat/sessions/:id/runs/:runId/resume`  | 先补快照再推增量的 SSE      |
| 提交反馈     | `POST /ai/chat/sessions/:id/runs/:runId/respond` | 同一运行的续跑 SSE          |

一期个人聊天入口复用已有 `ai:chat:use`，各路由再检查属主与运行状态；模型管理继续使用精确的 `ai:model:*` 权限项。新增菜单/按钮、角色关系和前端类型声明在系统 MySQL/前端同步，不自动给所有角色授权。需要跨用户的运行管理时再单独定义管理权限。

管理接口使用 AjaxResult。实际守卫/过滤器可能以 HTTP 200 返回 `body.code` 为 401/403 的业务错误，前端同时检查业务码；不能只检查 HTTP 状态。

聊天使用 POST/Fetch SSE，复用 Token 获取、地址和登录失效处理；XRequest 不自动经过 Umi 拦截器。流开启前失败按管理错误契约处理，开启后的运行错误使用业务终态事件。实施时验证 Nginx 的缓冲、超时、断连和 SSE 转发，现有分流不等于流式已验收。

### 系统业务工具的调用方式

独立 AI 应用不能直接注入运行在系统进程中的用户、部门、日志 Service。业务数据和范围查询继续由系统服务执行，AI 将明确的业务查询适配为工具。

- AI 通过 MCP HTTP 入口调用系统工具，连接携带本次真实用户 Token。登录日志和操作日志工具沿用 `monitor:loginlog:list` 与 `monitor:operlog:list`，各业务工具按实际需要复用系统端的数据范围。
- 用户、部门、角色和范围来自服务端登录态，不把模型提供的 ID、权限数组或 SQL 当作授权条件。
- AI 自有配置/知识库等本地工具可注入 AI 服务；系统工具不直连 MySQL，不跨 PG/MySQL 拼接业务查询。
- 内部来源头和 InnerAuth 不能替代完整登录用户与数据范围；带来源/用户头不等于获得完整 SysLoginUser。
- 共享 Redis 只用于登录态消费；后台 Worker 的身份恢复、有效期与权限复核在长任务阶段明确设计。

### AI 日志与已知问题

当前 LoggerModule 提供运行日志能力，AI 应用没有注册操作日志 APP_INTERCEPTOR。模型 @Log 的排除请求体/响应体选项目前仅作为元数据存在，不表示操作日志已经落库。

日志上报可复用 LogInterceptor/RpcLogService 的项目扩展点，但当前 RpcLogService.add() 只是 console 输出，system 也需明确受控接收契约。完成实现需同时具备 AI 拦截器、应用级 RPC 适配和系统接收端；用真实记录进入 sys_oper_log 验收后才能标记已完成。

公共 ServiceExceptionFilter 的校验错误分支记录完整 request.body，模型密钥可能进入该日志；用户明确要求保持 common-core 和系统配置原样。这处问题单列待办，不能在开发聊天时顺手改公共包，也不能宣称校验异常路径已脱敏。连接测试自身错误分类与管理响应隐藏仍有效。

日志上报及校验异常处理是单独的工作项；本次只记录设计和现状，没有实现或回退相关代码。

## 总体能力和阶段顺序

| 阶段               | 交付                                                                         | 重点                         |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------- |
| 0：独立服务迁移    | 已提交 `9e037fc`：AI 应用、PG 模型、共享登录态、分流、SQL 与依赖迁移         | 当前源码基线与现有数据       |
| 模型基础补齐       | 模型复制（后续）、聊天目录、权限菜单接入与真实浏览器验证                     | 配置与调用闭环               |
| 1a：完整聊天       | 单 Agent、参考 UI、Session/Message/Run、PostgresSaver、流式、停止/重试和恢复 | 功能、运行状态与持久化一致性 |
| 1b：业务工具与图表 | 已完成。系统 MCP Server、AI MCP Client、登录/操作日志工具和图表技能均已接入  | 业务查询与展示               |
| 2a：系统在线文档   | 进行中。后端模块、表、菜单和前端列表/编辑/分享页已实现，待浏览器验收         | 文档可独立使用并积累内容     |
| 2b：AI 文档检索    | 在线文档验收后，由 AI 拉取原文，接入切片、Embedding、权限检索和引用          | 复用系统文档与来源核验       |
| 3：业务报告        | 复用现有 Skills 和日志工具，接入报告模板，组合统计、制度引用和图表           | 真实业务组合验收             |
| 4：复杂长任务      | 后台 Worker、持久事件、长期记忆、沙箱与评估                                  | 可恢复执行和任务协作         |

### 第一步：系统在线文档

在 `vivy-system` 内原生实现可供其他业务复用的文档模块，沿用现有 NestJS、TypeORM、MySQL、Umi 与 Ant Design。编辑与阅读复用已有的 [MarkdownEditor](../../vivy-react/src/components/MarkdownEditor/index.tsx) 和 [MarkdownViewer](../../vivy-react/src/components/MarkdownEditor/MarkdownViewer.tsx)。

| 功能       | 首版交付                                                                                                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 管理列表   | 系统后台提供分页列表，按标题搜索顶层文档，可新建、打开、编辑或删除。点击「编辑」时打开独立浏览器窗口或标签页，管理列表留在原页。                                           |
| 独立文档页 | 独立页包含文档目录、正文和大纲，桌面端可拖动分隔线调整目录和大纲宽度。大纲根据正文标题生成，支持点击跳转。文档可以同时拥有正文和子文档，支持新建子文档、改名、移动和排序。 |
| 正文与存储 | Markdown 原文由 `vivy-system` 存入 MySQL。文档页记录稳定 ID、父页 ID、同级顺序、标题、正文和更新时间。树接口只返回节点信息，正文按页读取。页面移动后原链接仍可访问。       |
| 分享       | 可为整个空间或当前文档创建只读分享链接，支持复制、关闭和重新开启。重新开启保留原链接及访问方式。公开链接允许匿名访问，需要登录的链接在登录成功后返回原分享页。             |
| 权限       | 管理、编辑和创建分享沿用后台角色权限。分享页使用独立的只读入口，后端每次检查链接状态和访问方式。受限页面内的图片也按同一访问条件提供。                                     |

首版在 `vivy-system/src/modules/docs/space/` 放置文档空间逻辑（`docs` 为独立模块，`space` 是其子模块），前端落在 `src/pages/docs/space/` 和 `src/apis/docs/space/`。MySQL 用 `doc_space` 保存文档空间（管理端列表的一行），`doc_space_page` 用 `space_id + parent_id` 保存空间内页面树和正文，`doc_space_share` 保存空间/页面关联、随机分享标识、访问方式、状态和审计字段。空间与页面主键使用 nanoid 字符串，不使用自增 ID。文档空间默认关闭分享。首版交付到页面维护、独立阅读编辑和两种分享方式，实时协作等高级能力后续按需求评估。

### 第二步：AI 拉取文档并建立检索

- 在线文档功能验收且已有可用内容后，`vivy-ai` 通过系统端受控读取接口拉取选定文档，使用稳定页面 ID、正文与更新时间同步数据。文档原文以 `vivy-system` 为准。用于 AI 检索的范围和授权由系统端确定，访客分享链接只用于阅读分享页。
- AI 侧基于已拉取的 Markdown 按标题和段落切片，接入 Embedding、索引、权限检索和原文引用。接入时确定模型和向量存储，验证编辑、删除及权限变化能反映到检索结果。聊天入口自动按访问权限检索。

### 后续核心功能

- **业务报告**：在现有技能加载机制上增加报告 `SKILL.md` 与模板，复用登录日志工具、制度检索与图表渲染。技能版本、发布和授权按业务需求扩展。
- **长任务**：现有聊天已支持中断反馈续跑。后台 Worker、持久事件、自动订阅恢复和跨会话记忆按实际阶段加入。Bull/Redis 作为候选，脚本执行需要隔离沙箱。

报告阶段的组合验收为：**使用现有日志工具查询近七天的登录失败记录 → 检索相关制度 → 按报告 Skill 生成报告 → 展示图表、来源与文件。**

## 实施顺序与验收

### 已完成或已确定

- [x] 独立 vivy-ai、PG 模型、登录态共享与前端/网关分流已提交至 `9e037fc`；模型数据迁移已结束。
- [x] 参考源码、UI、消息 parts、会话/Run/checkpoint 和停止/重试方式已整理。
- [x] 用户确定 AI 业务和 checkpoint 使用现有 PG，官方 PostgresSaver 为接入方案。
- [x] 全部 AI 代码目标位置改为独立应用，系统业务数据查询改为受控跨服务入口。
- [x] 本轮仅实现 chat 及必要项目接入，保持 model 与其他已有改动原样。

### 待开发与验收

- [x] 安装并锁定 DeepAgents、LangGraph、PostgresSaver 和三个 Ant Design X 包，验证 NodeNext/ESM。
- [x] 在 vivy-ai 注册 ChatModule、Provider 和 PG Session/Message/Run 实体，补增量 DDL 与系统菜单/权限。
- [x] 聊天模型目录已接入；按用户补充要求，模型模块与复制功能不在本轮修改范围。
- [x] PostgresSaver 初始化独立 schema，管理连接生命周期，验证框架迁移和恢复。
- [x] 完成参考面板、历史编辑、气泡、输入、折叠执行过程、窄屏与滚动规则。
- [x] 完成模型选择、草稿/连接隔离、请求幂等、会话互斥、消息排序和流式状态。
- [x] 验证停止竞态、重试保留尝试、断流手动同步、超时回收与迟到写入。
- [x] 验证 checkpoint 关闭/重连后保留上下文和工作文件，失败/取消不推进成功起点。
- [x] 验证 TypeORM/Saver 的独立收尾、正常关闭、应用重启和遗留 Run。
- [x] 完成 checkpoint 无法读回与 PG 终态写入失败的故障注入，验证失败分支不推进成功上下文。
- [ ] 完成真实模型配置后的登录、多轮、切换、停止/重试、刷新和重启浏览器验收。
- [x] 跑通系统 MCP Server 与 AI MCP Client，接入登录日志、操作日志和查询权限。
- [x] 接入图表渲染技能，支持在聊天回复中展示图表。
- [x] 在 `vivy-system` 接入文档与分享模块、MySQL 表、后台菜单和权限，完成顶层文档分页、标题搜索及页面树接口。已用接口验证列表、建文档、建多级页面、改正文、移动保护、删除级联；主键使用 nanoid。
- [ ] 从后台列表打开独立编辑窗口，创建主文档和多级子页，验证在线编辑、重开后读回、页面移动后原链接可访问，以及页内标题跳转。页面与接口已实现，待浏览器验收。
- [ ] 验证公开链接可匿名阅读，需要登录的链接在登录后回到原页，两个入口均为只读。关闭分享或删除页面后旧链接失效，直接请求正文、图片及编辑接口时同样执行权限检查。公开/登录两种分享、关闭后失效、单页分享越权读取已在接口层验证；登录跳回原页和只读前端待浏览器验收。
- [ ] 录入首批实际文档并完成独立文档验收。随后由 `vivy-ai` 拉取系统文档，验收权限检索、原文引用、编辑与删除后的同步。
- [ ] 使用现有日志工具完成登录失败分析报告的组合验收。
- [ ] AI 操作日志上报、校验异常日志处理和其他候选任务按单独范围推进。

### 验证方式

| 范围        | 必要检查                                                               |
| ----------- | ---------------------------------------------------------------------- |
| Nest/DI     | AI 构建和测试类型检查，真实 TestingModule 加载 Controller/Provider     |
| 数据与授权  | 独立 PG 测试库验证会话、Run、锁、索引、事务、属主和拒绝路径            |
| 框架状态    | 实际 PostgresSaver 与文件/规划状态，重连后继续，多次失败/取消分支      |
| 模型与协议  | 实际 SDK + 本地模拟 Provider，文本/公开 reasoning/工具、网络分块与终态 |
| 前端        | 历史编辑、IME、选模/草稿隔离、滚动、重复提交、迟到事件与停止/重试      |
| 网关/浏览器 | 同源 AI 分流、SSE、Token/失效、真实模型、多轮和状态同步                |
| 本次文档    | 内容、源码/引用路径、Prettier 和 VitePress 构建                        |

后续代码实施采用对应范围的命令，避免将迁移交接的旧测试成绩当作新增聊天验证：

```sh
pnpm build:common
pnpm --filter vivy-ai build
pnpm --filter vivy-react build
pnpm --filter vivy-react exec tsc --noEmit
pnpm test
pnpm test:typecheck
pnpm exec vitest run --config vitest.config.e2e.ts
pnpm --filter docs build
```

系统应用发生菜单/业务接口改动时，同时检查 `pnpm --filter vivy-system build`。AI E2E 的 `AI_TEST_PG_URL` 必须指向独立 `vivy_ai_test`，共享认证的 `AI_TEST_REDIS_URL` 必须指向隔离测试 Redis db 15；未设置时相关测试会 skip，不能据此声称集成通过。测试数据、schema 和 Redis 会话的清理只作用于测试环境。

## 参考实现与迁移差异

### aicreation / canvas-agent

参考路径：

```text
/Users/lian/Desktop/Lian/github/aicreation/src/features/studio/canvas-agent
```

它是 Next.js 中的 DeepAgents 聊天模块，UI 使用 shadcn 体系的本地组件、Tiptap Markdown 和 Zustand 状态；服务端使用 Route Handler、Drizzle、PostgreSQL 和 PostgresSaver。相关业务表在 `src/db/schemas/canvas-agent.ts`，API 在 `src/app/api/studio/canvas-agent/`。

### 已有能力与未接入部分

| 参考实现已有                                               | 源码依据                                                          |
| ---------------------------------------------------------- | ----------------------------------------------------------------- |
| DeepAgents 的规划与会话虚拟工作文件                        | `runtime/agent.ts`：`createDeepAgent`、`StateBackend`、规划中间件 |
| 项目会话、模型选择、发送、停止、重试、历史管理             | `services/`、`stores/`、`actions/api.ts`                          |
| 可用模型目录与服务端模型配置分开，支持三种 Provider 适配器 | `services/models.ts`、`runtime/model.ts`                          |
| 运行时冻结用户、项目、画布、模型与 Run 上下文              | `services/runs/prepare.ts`、`schemas.ts`                          |
| 会话、消息和 Run 分表，请求幂等与单会话运行互斥            | 数据表定义、`services/runs/mutations.ts`                          |
| 框架状态持久化、从成功分支继续、失败/取消不推进成功起点    | `runtime/checkpointer.ts`、`services/stream.ts`                   |
| 框架事件转换为有序业务消息 parts，正文、工具和规划分开展示 | `runtime/protocol.ts`、`schemas.ts`、`state.ts`                   |
| SSE 分块解码、Schema 校验、增量批处理与终态快照            | `actions/stream.ts`、`services/stream.ts`                         |
| 工具名称到自定义结果组件的注册表                           | `components/messages/tool-renderers/`                             |
| 回滚、停止竞态、checkpoint、超时、断流及网络分块的测试定义 | `services/runs/__tests__/`、`actions/stream.test.ts` 等           |

参考模块当前没有接入业务 Skills 配置、RAG、MCP 或用户审批流程；真实画布读取、节点编辑、素材生成和网页浏览工具也尚未接入。虚拟工作文件保存在框架状态中，不能据此视为拥有宿主文件系统或业务画布操作能力。

它的执行生命周期依附发送请求：执行连接断开时中止执行并保存部分结果，异常遗留 Run 通过后续读取回收。已有 Run 的重复请求只读取快照，属于订阅回放，不重新执行模型；回放连接断开不会取消原执行。后台 Worker、持久化事件日志和刷新后的自动续接仍属于后续扩展。

### 最值得复用的设计

1. **会话、消息、Run、checkpoint 分工**：页面历史读取业务消息表；Agent 下一轮从成功 checkpoint 恢复。一个 Run 表示一次尝试，重试保留原输入并创建新的助手消息和 Run。
2. **先提交业务事务，再执行模型**：会话锁、锁内幂等检查、运行互斥、序号分配和消息占位先原子提交，模型执行期间不占用长事务。
3. **稳定业务协议**：LangGraph v3 事件通过唯一适配入口转成业务 parts，UI 和数据库不依赖供应商原始事件。part 首次出现的位置在增量、快照和历史中保持一致。
4. **可靠收尾**：确认本轮根图 checkpoint 已持久化后，事务提交 Run、完整回复和成功指针。旧执行器只能写仍在运行的 Run；已提交的停止意图参与最终状态裁定。
5. **停止与断流分开处理**：停止按钮提交服务端取消意图，保留 SSE 接收最终快照；关闭执行连接则走断连取消。缺少最终事件时保留部分回复，以服务端已保存状态同步。
6. **会话级状态和连接身份**：每段会话保留草稿、模型、消息和 Run；切换视图不让迟到事件写入其他会话，生命周期清理使旧请求失效。
7. **结果组件扩展**：工具文字与结构化 artifact 分开，按工具名称注册 Summary/Details；业务表格、图表和文件卡片可以沿用这个扩展点。
8. **模型目录与执行配置分开**：前端只获取可选模型的展示字段；服务端在新 Run 前读取当前连接配置，并固定本轮模型。跨 Provider 的历史兼容处理集中在模型适配层。

参考实现使用 64ms 增量批处理、事件驱动的 750ms 部分保存、15 秒 SSE 心跳、180 秒执行超时。它们是参考参数，Vivy 按消息量、模型耗时和存储压力配置与验证。

### 独立 AI 应用的适配差异

| 参考项目方式                     | Vivy 适配                                                                        |
| -------------------------------- | -------------------------------------------------------------------------------- |
| Next Route Handler / server-only | 独立 Nest AI 应用的 Controller/Service/Module，保持 ESM 与 DI                    |
| Drizzle + PostgreSQL/JSONB       | TypeORM + PostgreSQL/JSONB，使用已有 PG 基类和明确事务                           |
| PG running 部分唯一索引          | PG 会话行锁 + 同会话运行的部分唯一索引，保留参考运行约束                         |
| 业务与 Saver 共用 PG 连接池      | 同一 vivy_ai 数据库与独立 runtime schema；TypeORM/Saver 池分别管理，收尾顺序明确 |
| 项目/画布归属                    | 系统 Redis 登录用户 + 精确权限 + AI 会话属主，系统业务范围在系统端执行           |
| 服务端本地业务 Service           | AI 本地服务正常注入；系统用户/部门/日志能力使用受控跨服务调用                    |
| shadcn/Tiptap/Zustand            | Ant Design X、X Markdown、Umi 与功能内协调层，保留交互和生命周期                 |
| 请求依附的 Run                   | 一期保留，后台 Worker/事件订阅在长任务阶段增加                                   |

参考中的 projectId、canvasId、画布工具和固定超时不整体搬入后台。上下文按真实用户与业务目标确定；参考的流批处理、部分保存、心跳和执行上限作为验证起点，不作为未经测试的生产默认结论。

### 模型配置参考

参考仓库根目录为 `/Users/lian/Desktop/Lian/github/aicreation`：

| 参考源码                                                       | 用途                                                  |
| -------------------------------------------------------------- | ----------------------------------------------------- |
| `src/db/schemas/model.ts`                                      | 模型连接字段，区分 Provider、来源、显示名称与调用标识 |
| `src/features/admin/model-agents/`                             | 管理、复制、启停与表单行为                            |
| `src/features/studio/canvas-agent/services/models.ts`          | 脱敏可选目录与新 Run 配置读取                         |
| `runtime/model.ts`、`runtime/model.test.ts`                    | 三种 Provider 工厂和跨 Provider 历史请求副本适配      |
| `stores/agent-model-store.ts`、`stores/agent-session-store.ts` | 请求去重、会话选择、迟到失效与最近 Run 恢复           |

参考管理接口会回传完整密钥，“测试智能体”按钮未实际测试。Vivy 继续保存明文连接密钥，但列表/详情不回显，连接测试已使用三类 SDK；当前未新增 Agent 管理表，提示词、工具和 Skills 组装按阶段放在执行层。

## 技术与参考资料

模型 SDK 保持迁移后的配置：`@langchain/core@1.5.1`、`@langchain/openai@1.8.5`、`@langchain/deepseek@1.1.26`、`@langchain/anthropic@1.6.6`，根依赖已有 `pg`。DeepAgents、LangChain/LangGraph、PostgresSaver 和 X 三包已接入聊天。`vivy-system` 使用 `@nestjs/mcp@1.0.0`，`vivy-ai` 使用 `@langchain/mcp-adapters@2.0.3`。

此前调研/参考依赖快照为 DeepAgents `^1.17.0`、LangChain `^1.6.7`、LangGraph `^1.7.5`、PostgresSaver `^1.1.4`、Ant Design X 三包 `2.10.0`、Nest MCP `0.0.4`；这些不是当前 AI 应用已安装的版本。实施时统一锁定，验证 peer、ESM、Provider 工具/流能力和实际协议。

- [Nest MCP](https://docs.nestjs.com/mcp/overview)与[官方仓库](https://github.com/nestjs/mcp)
- [LangChain/LangGraph/DeepAgents 关系](https://docs.langchain.com/oss/javascript/concepts/products)
- [DeepAgents SDK](https://docs.langchain.com/oss/javascript/deepagents/overview)、[Skills](https://docs.langchain.com/oss/javascript/deepagents/skills)、[Agent Skills](https://agentskills.io/specification)
- [LangGraph checkpointers](https://docs.langchain.com/oss/javascript/langgraph/checkpointers)、[官方 PostgresSaver](https://github.com/langchain-ai/langgraphjs/tree/main/libs/checkpoint-postgres)
- [MCP SDK v2](https://ts.sdk.modelcontextprotocol.io/v2/)与[授权规范](https://modelcontextprotocol.io/specification/latest/basic/authorization)
- [Ant Design X](https://ant-design-x.antgroup.com/index-cn)、[自定义 Chat Provider](https://ant-design-x.antgroup.com/x-sdks/chat-provider-custom-cn)、[XRequest](https://ant-design-x.antgroup.com/x-sdks/x-request-cn)、[useXChat](https://ant-design-x.antgroup.com/x-sdks/use-x-chat-cn)
- 项目 [AI 服务说明](../../vivy-modules/vivy-ai/README.md)、[本地开发](../development.md)、[系统权限](../back/common/security.md)、[数据权限](../back/common/datascope.md)、[异步上下文](../back/common/context.md)、[文件上传](../back/business/upload.md)

后续实施同步记录实际版本、schema/DDL、运行验证和已完成项。参考源码、历史成绩和方案选择保持各自状态，完整聊天验收通过后才标记聊天完成。
