import * as z from 'zod'

/** Agent 资源 ID 的参数校验。 */
export const agentIdSchema = z.string().min(1).max(36)

/** 供界面展示的可用模型信息。 */
export const agentModelSchema = z.object({
  id: agentIdSchema,
  provider: z.enum(['openai', 'anthropic', 'deepseek']),
  vendor: z.string(),
  modelName: z.string(),
  modelCode: z.string(),
})

/** 本轮冻结的身份与运行上下文。 */
export const agentContextSchema = z.object({
  userId: z.string().min(1),
  sessionId: agentIdSchema,
  runId: agentIdSchema,
})

/** 单次 Agent 尝试的运行状态。 */
export const agentRunStatusSchema = z.enum(['running', 'completed', 'failed', 'cancelled'])

/** 业务消息的展示与存储状态。 */
export const agentMessageStatusSchema = z.enum(['complete', 'streaming', 'failed', 'cancelled'])

/** 询问工具的单道题目，用户也可以填写选项之外的答案。 */
export const agentQuestionSchema = z.object({
  content: z.string().trim().min(1),
  options: z.array(z.string().trim().min(1)).min(1),
})

/** 业务消息的有序内容段，正文、思考、工具、规划、审批和询问。 */
export const agentPartSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('text'),
    id: z.string(),
    text: z.string(),
  }),
  z.object({
    type: z.literal('reasoning'),
    id: z.string(),
    text: z.string(),
    status: z.enum(['running', 'completed', 'failed', 'cancelled']),
    startedAt: z.string(),
    finishedAt: z.string().optional(),
  }),
  z.object({
    type: z.literal('tool'),
    id: z.string(),
    name: z.string(),
    label: z.string(),
    status: z.enum(['running', 'completed', 'failed', 'cancelled']),
    detail: z.string().optional(),
    input: z.record(z.string(), z.json()).optional(),
    output: z.string().optional(),
    artifact: z.json().optional(),
  }),
  z.object({
    type: z.literal('todos'),
    id: z.string(),
    items: z.array(
      z.object({
        content: z.string(),
        status: z.enum(['pending', 'in_progress', 'completed']),
      })
    ),
  }),
  z.object({
    type: z.literal('approval'),
    id: z.string(),
    status: z.enum(['waiting', 'approved', 'rejected', 'cancelled']),
    content: z.string(),
  }),
  z.object({
    type: z.literal('question'),
    id: z.string(),
    status: z.enum(['waiting', 'answered', 'cancelled']),
    questions: z.array(agentQuestionSchema.extend({ id: z.string() })).min(1),
    answers: z.array(z.object({ id: z.string(), content: z.string() })).optional(),
  }),
])

/** 项目对话的公开信息。 */
export const agentSessionSchema = z.object({
  id: agentIdSchema,
  title: z.string(),
  lastMessageAt: z.string().nullable(),
  createTime: z.string(),
  updateTime: z.string(),
})

/** 用于历史查询和流事件传输的业务消息。 */
export const agentMessageSchema = z.object({
  id: agentIdSchema,
  sessionId: agentIdSchema,
  runId: agentIdSchema.nullable(),
  sequence: z.number(),
  role: z.enum(['user', 'assistant']),
  parts: z.array(agentPartSchema),
  status: agentMessageStatusSchema,
  error: z.string().nullable(),
  createTime: z.string(),
  updateTime: z.string(),
})

/** 单次运行的公开信息与冻结上下文。 */
export const agentRunSchema = z.object({
  id: agentIdSchema,
  sessionId: agentIdSchema,
  userMessageId: agentIdSchema,
  assistantMessageId: agentIdSchema,
  modelId: agentIdSchema.nullable(),
  status: agentRunStatusSchema,
  context: agentContextSchema,
  error: z.string().nullable(),
  createTime: z.string(),
  finishedAt: z.string().nullable(),
})

/** 正文/思考使用增量事件，工具和状态使用完整 part 快照，最终事件以数据库结果为准。 */
export const agentStreamEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('run.started'),
    run: agentRunSchema,
    userMessage: agentMessageSchema,
    assistantMessage: agentMessageSchema,
  }),
  z.object({
    type: z.literal('message.delta'),
    messageId: agentIdSchema,
    partId: z.string(),
    delta: z.string(),
  }),
  z.object({
    type: z.literal('reasoning.delta'),
    messageId: agentIdSchema,
    partId: z.string(),
    delta: z.string(),
  }),
  z.object({
    type: z.literal('message.part'),
    messageId: agentIdSchema,
    part: agentPartSchema,
  }),
  z.object({
    type: z.literal('run.finished'),
    run: agentRunSchema,
    message: agentMessageSchema,
    session: agentSessionSchema,
  }),
])

/** 可用模型信息的校验结果类型。 */
export type AgentModel = z.infer<typeof agentModelSchema>

/** 本轮冻结上下文的校验结果类型。 */
export type AgentContext = z.infer<typeof agentContextSchema>

/** 业务消息内容段的校验结果类型。 */
export type AgentPart = z.infer<typeof agentPartSchema>

/** 项目对话公开信息的校验结果类型。 */
export type AgentSession = z.infer<typeof agentSessionSchema>

/** 业务消息的校验结果类型。 */
export type AgentMessage = z.infer<typeof agentMessageSchema>

/** 单次运行公开信息的校验结果类型。 */
export type AgentRun = z.infer<typeof agentRunSchema>

/** 单次运行状态的校验结果类型。 */
export type AgentRunStatus = z.infer<typeof agentRunStatusSchema>

/** 业务 SSE 事件的校验结果类型。 */
export type AgentStreamEvent = z.infer<typeof agentStreamEventSchema>
