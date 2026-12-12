import type { ProtocolEvent } from '@langchain/langgraph/stream'
import { DateUtils } from '@vivy-common/core'
import type { ToolApprovalRequest } from 'langchain'
import { nanoid } from 'nanoid'
import type { AgentPart, AgentRunStatus, AgentStreamEvent } from '../schemas.js'

import { agentPartSchema } from '../schemas.js'
import { askUserSchema, askUserTool } from '../tools/ask-user.js'
import { asRecord, collectToolLabels, finishAgentParts, readToolInput, readToolResult } from './helpers.js'

type PartEvent = Extract<AgentStreamEvent, { type: 'message.delta' | 'reasoning.delta' | 'message.part' }>

type ModelMessage = {
  id: string
  visible: boolean
  reasoningId: string
  reasoningBlocks: Map<number, string>
  outputStarted: boolean
}

type ModelUsage = {
  inputTokens: number
  outputTokens: number
  totalTokens: number
}

/**
 * 把一次运行的流式事件转换为页面与业务存储共用的内容段。
 * 内容段按首次出现的位置排列，后续更新不改变顺序。
 */
export class AgentProtocol {
  private partsById: Map<string, AgentPart>
  private messages = new Map<string, ModelMessage>()
  private usages = new Map<string, ModelUsage>()
  private toolLabels: ReadonlyMap<string, string> = collectToolLabels([])
  private planning = false

  constructor(
    private messageId: string,
    private emit: (event: PartEvent) => void,
    previousParts: AgentPart[] = [],
    private previousUsage?: unknown
  ) {
    this.partsById = new Map(previousParts.map((part) => [part.id, part]))
  }

  /** 本轮助手消息标识，所有内容段都归属这条消息。 */
  get id() {
    return this.messageId
  }

  /** 本轮已生成的内容段，按出现顺序排列。 */
  get parts() {
    return Array.from(this.partsById.values())
  }

  /** 本轮所有模型调用的累计用量。 */
  get usage() {
    const previous = asRecord(this.previousUsage)
    return Array.from(this.usages.values()).reduce(
      (sum, item) => ({
        inputTokens: sum.inputTokens + item.inputTokens,
        outputTokens: sum.outputTokens + item.outputTokens,
        totalTokens: sum.totalTokens + item.totalTokens,
      }),
      {
        inputTokens: Number(previous.inputTokens ?? 0),
        outputTokens: Number(previous.outputTokens ?? 0),
        totalTokens: Number(previous.totalTokens ?? 0),
      }
    )
  }

  /** 设置本轮工具的展示文案。 */
  setToolLabels(labels: ReadonlyMap<string, string>) {
    this.toolLabels = labels
  }

  /** 更新内容段，内容有变化时同步给页面。 */
  private part(part: AgentPart) {
    if (JSON.stringify(this.partsById.get(part.id)) === JSON.stringify(part)) {
      return
    }

    this.partsById.set(part.id, part)
    this.emit({ type: 'message.part', messageId: this.messageId, part })
  }

  /** 追加正文，供页面流式展示。 */
  private textDelta(id: string, delta: string) {
    if (!delta) {
      return
    }

    const current = this.partsById.get(id)
    this.partsById.set(id, {
      type: 'text',
      id,
      text: (current?.type === 'text' ? current.text : '') + delta,
    })
    this.emit({ type: 'message.delta', messageId: this.messageId, partId: id, delta })
  }

  /** 汇总本次模型调用的思考内容，内容延续时追加，被修正时整段更新。 */
  private reasoningContent(message: ModelMessage, index: number, text: string, append: boolean, active = false) {
    const previous = message.reasoningBlocks.get(index) ?? ''
    message.reasoningBlocks.set(index, append ? previous + text : text)

    let current = this.partsById.get(message.reasoningId)
    if (current?.type !== 'reasoning') {
      return
    }

    // 多块思考之间可出现 block-finish；下一块开始时继续显示运行状态。
    if (active && !message.outputStarted && current.status === 'completed') {
      current = { ...current, status: 'running', finishedAt: undefined }
      this.part(current)
    }

    const nextText = Array.from(message.reasoningBlocks.entries())
      .sort(([a], [b]) => a - b)
      .map(([, value]) => value)
      .filter(Boolean)
      .join('\n\n')

    if (nextText === current.text) {
      return
    }

    const part = { ...current, text: nextText }
    if (nextText.startsWith(current.text)) {
      this.partsById.set(part.id, part)
      this.emit({
        type: 'reasoning.delta',
        messageId: this.messageId,
        partId: part.id,
        delta: nextText.slice(current.text.length),
      })
    } else {
      this.part(part)
    }
  }

  /** 结束本次思考过程，已展示的思考内容保持不变。 */
  private completeReasoning(message: ModelMessage) {
    const part = this.partsById.get(message.reasoningId)
    if (part?.type === 'reasoning' && part.status === 'running') {
      this.part({ ...part, status: 'completed', finishedAt: DateUtils.formatDateTime() })
    }
  }

  /** 正文或工具调用开始输出，同时结束当前思考过程。 */
  private startOutput(message: ModelMessage) {
    message.outputStarted = true
    this.completeReasoning(message)
  }

  /** 接收一条框架事件并转换为业务内容段，工具内部的输出不进入本轮结果。 */
  accept(event: ProtocolEvent) {
    const { namespace } = event.params
    const data = asRecord(event.params.data)

    // 工具事件自身位于工具命名空间下；先取父级再判断，避免误过滤主图的工具调用。
    const parentNamespace = event.method === 'tools' ? namespace.slice(0, -1) : namespace
    if (parentNamespace.some((segment) => segment.startsWith('tools:'))) {
      return
    }

    if (event.method === 'messages') {
      this.acceptMessage(event, data)
    } else if (event.method === 'tools') {
      this.acceptTool(data)
    } else if (event.method === 'values' && this.planning && namespace.length === 0 && Array.isArray(data.todos)) {
      this.acceptTodos(data.todos)
    }
  }

  /** 处理模型消息事件：思考、正文与用量。 */
  private acceptMessage(event: ProtocolEvent, data: Record<string, unknown>) {
    const { namespace, node } = event.params
    const scope = namespace.join('/')
    const key = `${scope}/${typeof data.run_id === 'string' ? data.run_id : ''}`

    if (data.event === 'message-start') {
      const id = String(data.id ?? data.run_id ?? scope)
      const visible = // 原生 v3 事件省略 role，由主模型节点归属识别回复。
        (data.role === undefined || data.role === 'ai') &&
        (node === 'model_request' ||
          node === 'model' ||
          namespace.at(-1)?.startsWith('model_request:') === true ||
          namespace.at(-1)?.startsWith('model:') === true)

      const message: ModelMessage = {
        id,
        visible,
        reasoningId: `reasoning:${id}`,
        reasoningBlocks: new Map(),
        outputStarted: false,
      }

      this.messages.set(key, message)
      if (message.visible) {
        this.part({
          type: 'reasoning',
          id: message.reasoningId,
          text: '',
          status: 'running',
          startedAt: DateUtils.formatDateTime(),
        })
      }
    }

    const message = this.messages.get(key)
    if (!message) {
      return
    }

    if (data.event === 'message-finish') {
      this.startOutput(message)
      const usage = asRecord(data.usage)
      const inputTokens = Number(usage.input_tokens ?? 0)
      const outputTokens = Number(usage.output_tokens ?? 0)

      // 每次模型调用的最终用量按 message.id 覆盖，重复结束事件不会重复累加 token。
      this.usages.set(message.id, {
        inputTokens,
        outputTokens,
        totalTokens: Number(usage.total_tokens ?? inputTokens + outputTokens),
      })
    }

    if (!message.visible) {
      return
    }

    const index = Number(data.index ?? 0)
    const id = `${message.id}:${index}`
    const content = asRecord(data.content)
    const delta = asRecord(data.delta)

    if (data.event === 'content-block-start') {
      if (content.type === 'reasoning') {
        this.reasoningContent(message, index, String(content.reasoning ?? ''), false, true)
      } else if (content.type === 'text') {
        this.startOutput(message)
        this.textDelta(id, String(content.text ?? ''))
      } else {
        this.startOutput(message)
      }
    } else if (data.event === 'content-block-finish') {
      if (content.type === 'reasoning') {
        this.reasoningContent(message, index, String(content.reasoning ?? ''), false)
        this.completeReasoning(message)
      } else if (content.type === 'text') {
        this.startOutput(message)
        this.part({ type: 'text', id, text: String(content.text ?? '') })
      }
    } else if (data.event === 'content-block-delta') {
      if (delta.type === 'reasoning-delta') {
        this.reasoningContent(message, index, String(delta.reasoning ?? ''), true, true)
      } else if (delta.type === 'text-delta') {
        this.startOutput(message)
        this.textDelta(id, String(delta.text ?? ''))
      }
    }
  }

  /** 处理工具调用的开始、结束与失败。 */
  private acceptTool(data: Record<string, unknown>) {
    const id = `call:${String(data.tool_call_id)}`

    if (data.event === 'tool-started') {
      const name = String(data.tool_name)
      const input = readToolInput(data.input)
      const detail = input.description ?? input.file_path ?? input.path ?? input.pattern

      this.part({
        type: 'tool',
        id,
        name,
        label: this.toolLabels.get(name) ?? name,
        status: 'running',
        input,
        ...(typeof detail === 'string' ? { detail: detail.slice(0, 500) } : {}),
      })

      // 规划同步为独立内容段。
      if (name === 'write_todos') {
        this.planning = true
        this.acceptTodos(input.todos)
      }
    } else if (data.event === 'tool-finished' || data.event === 'tool-error') {
      const current = this.partsById.get(id)
      if (current?.type !== 'tool') {
        return
      }

      // 框架返回统一读取为公开结果，再写回原内容段；只有工具保存 artifact。
      const result = data.event === 'tool-error' ? { output: '执行失败。', failed: true } : readToolResult(data.output)

      this.part({
        ...current,
        status: result.failed ? 'failed' : 'completed',
        output: result.output,
        ...('artifact' in result && result.artifact !== undefined ? { artifact: result.artifact } : {}),
      })
    }
  }

  /** 更新任务规划，内容不合法时保持原状。 */
  private acceptTodos(value: unknown) {
    const result = agentPartSchema.safeParse({ type: 'todos', id: 'plan', items: value })
    if (result.success) {
      this.part(result.data)
    }
  }

  /** 将当前工具的中断请求转为待处理内容段。 */
  interrupt(request: ToolApprovalRequest): AgentPart {
    if (request.name === askUserTool.name) {
      const { questions } = askUserSchema.parse(request.args)
      return {
        type: 'question',
        id: nanoid(),
        status: 'waiting',
        questions: questions.map((question) => ({ id: nanoid(), ...question })),
      }
    }

    return {
      type: 'approval',
      id: nanoid(),
      status: 'waiting',
      content: request.description,
    }
  }

  /** 收尾仍在执行的过程，页面与最终落库使用同一份结果。 */
  finish(status: Exclude<AgentRunStatus, 'running'>) {
    for (const part of finishAgentParts(this.parts, status)) {
      this.part(part)
    }
  }
}
