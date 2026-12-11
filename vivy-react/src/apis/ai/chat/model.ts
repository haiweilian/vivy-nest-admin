/** 供界面展示的可用模型信息。 */
export interface AgentModel {
  id: string
  provider: 'openai' | 'anthropic' | 'deepseek'
  vendor: string
  modelName: string
  modelCode: string
}

/** 本轮冻结的身份与运行上下文。 */
export interface AgentContext {
  userId: string
  sessionId: string
  runId: string
}

/** 单次 Agent 尝试的运行状态。 */
export type AgentRunStatus = 'running' | 'completed' | 'failed' | 'cancelled'

/** 业务消息的展示与存储状态。 */
export type AgentMessageStatus = 'complete' | 'streaming' | 'failed' | 'cancelled'

/** 正文内容段。 */
export interface AgentTextPart {
  type: 'text'
  id: string
  text: string
}

/** 思考过程内容段。 */
export interface AgentReasoningPart {
  type: 'reasoning'
  id: string
  text: string
  status: 'running' | 'completed' | 'failed' | 'cancelled'
  startedAt: string
  finishedAt?: string
}

/** 工具调用内容段。 */
export interface AgentToolPart {
  type: 'tool'
  id: string
  name: string
  label: string
  status: 'running' | 'completed' | 'failed' | 'cancelled'
  detail?: string
  input?: Record<string, unknown>
  output?: string
  artifact?: unknown
}

/** 任务规划内容段。 */
export interface AgentTodosPart {
  type: 'todos'
  id: string
  items: { content: string; status: 'pending' | 'in_progress' | 'completed' }[]
}

/** 工具审批内容段。 */
export interface AgentApprovalPart {
  type: 'approval'
  id: string
  status: 'waiting' | 'approved' | 'rejected' | 'cancelled'
  content: string
}

/** 用户询问内容段。 */
export interface AgentQuestionPart {
  type: 'question'
  id: string
  status: 'waiting' | 'answered' | 'cancelled'
  questions: { id: string; content: string; options: string[] }[]
  answers?: ChatQuestionAnswer[]
}

/** 业务消息的有序内容段，正文、思考、工具、规划、审批和询问。 */
export type AgentPart =
  AgentTextPart | AgentReasoningPart | AgentToolPart | AgentTodosPart | AgentApprovalPart | AgentQuestionPart

/** 项目对话的公开信息。 */
export interface AgentSession {
  id: string
  title: string
  lastMessageAt: string | null
  createTime: string
  updateTime: string
}

/** 用于历史查询和流事件传输的业务消息。 */
export interface AgentMessage {
  id: string
  sessionId: string
  runId: string | null
  sequence: number
  role: 'user' | 'assistant'
  parts: AgentPart[]
  status: AgentMessageStatus
  error: string | null
  createTime: string
  updateTime: string
}

/** 单次运行的公开信息与冻结上下文，供前端恢复状态。 */
export interface AgentRun {
  id: string
  sessionId: string
  userMessageId: string
  assistantMessageId: string
  modelId: string | null
  status: AgentRunStatus
  context: AgentContext
  error: string | null
  createTime: string
  finishedAt: string | null
}

/** 正文/思考使用增量事件，工具和状态使用完整 part 快照，最终事件以数据库结果为准。 */
export type AgentStreamEvent =
  | { type: 'run.started'; run: AgentRun; userMessage: AgentMessage; assistantMessage: AgentMessage }
  | { type: 'message.delta'; messageId: string; partId: string; delta: string }
  | { type: 'reasoning.delta'; messageId: string; partId: string; delta: string }
  | { type: 'message.part'; messageId: string; part: AgentPart }
  | { type: 'run.finished'; run: AgentRun; message: AgentMessage; session: AgentSession }

/** 历史与最新运行快照 */
export interface ChatHistory {
  session: AgentSession
  messages: AgentMessage[]
  latestRun: AgentRun | null
}

/** 单项审批结果。 */
export interface ChatApprovalDecision {
  id: string
  value: 'approved' | 'rejected'
}

/** 单道问题的答案。 */
export interface ChatQuestionAnswer {
  id: string
  content: string
}

/** 发送新消息与业务重试都创建新运行，可以按原请求 ID 恢复。 */
export type NewChatRunParams =
  | { action: 'send'; modelId: string; clientRequestId: string; message: string }
  | { action: 'retry'; modelId: string; clientRequestId: string; runId: string }

/** 接回运行、提交审批或回答问题都会更新已有运行的助手消息。 */
export type ChatRunParams =
  | NewChatRunParams
  | { action: 'resume'; runId: string }
  | { action: 'approval'; runId: string; decision: ChatApprovalDecision }
  | { action: 'question'; runId: string; answers: ChatQuestionAnswer[] }
