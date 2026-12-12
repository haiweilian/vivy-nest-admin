import { aborted } from 'node:util'
import { HumanMessage } from '@langchain/core/messages'
import type { StructuredToolInterface } from '@langchain/core/tools'
import { Command } from '@langchain/langgraph'
import type { MCPAdapter, MCPAdapterConfig } from '@langchain/mcp-adapters'
import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@vivy-common/config'
import { DateUtils, SecurityContext, ServiceException } from '@vivy-common/core'
import type { Response } from 'express'
import { isToolApprovalInterrupt } from 'langchain'
import { DataSource } from 'typeorm'
import { ChatCheckpointService } from './chat-checkpoint.service.js'
import type { PreparedChatRun } from './chat.service.js'
import { AiChatMessage } from './entities/ai-chat-message.entity.js'
import { AiChatRun } from './entities/ai-chat-run.entity.js'
import { AiChatSession } from './entities/ai-chat-session.entity.js'
import { createMcp, loadMcpTools } from './mcp/index.js'
import { createChatAgent } from './runtime/agent.js'
import { collectToolLabels, finishAgentParts } from './runtime/helpers.js'
import { AgentProtocol } from './runtime/protocol.js'
import type { AgentPart, AgentRunStatus, AgentStreamEvent } from './schemas.js'
import { localTools } from './tools/index.js'

// 聊天流保存间隔，单位毫秒
const CHAT_SAVE_INTERVAL_MS = 750

// 无订阅者时保留运行的时间，单位毫秒
const CHAT_RESUME_GRACE_MS = 15_000

// 发现 MCP 工具的最长等待时间，单位毫秒
const MCP_DISCOVERY_TIMEOUT_MS = 5_000

// SSE 响应头，所有订阅连接保持一致
const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  'X-Accel-Buffering': 'no',
}

/** 一次运行在进程内的连接状态：中止器、内容协议与全部订阅者 */
interface RunChannel {
  id: string
  controller: AbortController
  protocol: AgentProtocol
  started: Extract<AgentStreamEvent, { type: 'run.started' }>
  subscribers: Set<Response>
  timer: NodeJS.Timeout | null
}

/** 单进程内的聊天执行、停止、SSE广播与结果落库 */
@Injectable()
export class ChatStreamService {
  private channels = new Map<string, RunChannel>()
  private logger = new Logger(ChatStreamService.name)

  constructor(
    private dataSource: DataSource,
    private checkpoints: ChatCheckpointService,
    private securityContext: SecurityContext,
    private config: ConfigService
  ) {}

  /** 直接中止当前进程中的运行，保留发送连接等待终态 */
  cancel(runId: string) {
    this.channels.get(runId)?.controller.abort('cancel')
  }

  /** 流式执行期间定时保存已生成内容 */
  async partial(run: AiChatRun, parts: AgentPart[]) {
    const repository = this.dataSource.getRepository(AiChatMessage)
    const message = await repository.findOneByOrFail({ id: run.assistantMessageId })
    message.parts = parts
    await repository.save(message)
  }

  /** 保存本次执行的结束快照，完整回复成功时更新会话检查点 */
  async finish(
    current: AiChatRun,
    status: Exclude<AgentRunStatus, 'running'>,
    error: string | null,
    checkpointId: string | null,
    parts: AgentPart[],
    usage?: unknown,
    interrupt?: NonNullable<AiChatRun['interrupt']>
  ) {
    return this.dataSource.transaction(async (manager) => {
      // 与用户提交和停止共用会话锁，防止交叉写入运行和消息状态。
      const session = await manager.findOneOrFail(AiChatSession, {
        where: { id: current.sessionId },
        lock: { mode: 'pessimistic_write' },
      })
      const run = await manager.findOneByOrFail(AiChatRun, { id: current.id })
      const message = await manager.findOneByOrFail(AiChatMessage, { id: run.assistantMessageId })

      const now = DateUtils.formatDateTime()
      if (interrupt && run.cancelRequestedAt) {
        status = 'cancelled'
        error = null
        interrupt = undefined
      }

      run.status = status
      run.finishedAt = now
      run.error = error
      run.usage = usage || null

      // 消息：收尾仍在执行的步骤，成功落 complete，失败和停止保留对应状态。
      message.parts = finishAgentParts(parts, status, now)
      message.status = status === 'completed' ? 'complete' : status
      message.error = error

      // 会话：回复完整结束后前进检查点，中断时保留最近成功起点。
      if (status === 'completed' && !interrupt) session.checkpointId = checkpointId
      session.lastMessageAt = now

      await manager.save(message)
      await manager.save(session)
      const { interrupt: _, ...result } = await manager.save(AiChatRun, {
        ...run,
        interrupt: interrupt ?? null,
      })
      return { run: result, message, session }
    })
  }

  /** 执行一条运行，广播事件并保存结果 */
  async send(prepared: PreparedChatRun, response: Response) {
    const { interrupt: _, ...run } = prepared.run
    const { id } = run

    // 本轮的中止器，停止与宽限超时都通过它中断执行。
    const controller = new AbortController()
    const signal = controller.signal

    // 协议实例绑定助手消息，本轮所有内容段都写到这条消息上。
    const protocol = new AgentProtocol(
      prepared.assistantMessage.id,
      (event) => this.publish(id, event),
      prepared.assistantMessage.parts,
      prepared.run.usage
    )

    const channel: RunChannel = {
      id,
      controller,
      protocol,
      started: {
        type: 'run.started',
        run,
        userMessage: prepared.userMessage,
        assistantMessage: prepared.assistantMessage,
      },
      subscribers: new Set(),
      timer: null,
    }

    this.channels.set(id, channel)
    this.attach(channel, response)

    // 心跳是 SSE 注释帧，防止代理在模型思考期间判定连接空闲。
    const heartbeat = setInterval(() => {
      for (const subscriber of channel.subscribers) {
        if (!subscriber.destroyed && !subscriber.writableEnded) subscriber.write(': heartbeat\n\n')
      }
    }, 15_000)

    try {
      let status: Exclude<AgentRunStatus, 'running'> = 'completed'
      let error: string | null = null
      let checkpointId: string | null = null
      let interrupt: NonNullable<AiChatRun['interrupt']> | undefined
      let interruptPart: AgentPart | undefined
      let mcp: MCPAdapter | undefined

      try {
        // 每次实际执行重新发现工具，连接与本次请求的登录态绑定。
        const servers = this.config.get<MCPAdapterConfig['servers']>('mcp.servers', {})
        let mcpTools: StructuredToolInterface[] = []
        if (Object.keys(servers).length) {
          mcp = createMcp(servers, this.securityContext.getToken(), ({ serverName }) => {
            this.logger.warn({ message: 'MCP 服务连接或工具发现失败', serverName })
          })
          const deadline = AbortSignal.any([signal, AbortSignal.timeout(MCP_DISCOVERY_TIMEOUT_MS)])
          const discovered = await Promise.race([loadMcpTools(mcp), aborted(deadline, mcp)])
          signal.throwIfAborted()
          if (discovered) {
            mcpTools = discovered
          } else {
            this.logger.warn({ message: 'MCP 工具发现超时', runId: id })
          }
        }

        // 汇总本轮工具的展示文案，再执行模型回复并获取检查点和中断信号。
        const tools = [...localTools, ...mcpTools]
        protocol.setToolLabels(collectToolLabels(tools))
        const result = await this.stream(prepared, signal, protocol, tools)
        checkpointId = result.checkpointId
        if (result.interrupt) {
          interruptPart = protocol.interrupt(result.interrupt.value)
          interrupt = { checkpointId, interruptId: result.interrupt.id }
        }
      } catch (cause) {
        // 中止一律按取消收尾，不写错误文案。
        if (signal.aborted) {
          status = 'cancelled'
          error = null
        }
        // 模型或框架报错只记类型，不把内部细节暴露给前端。
        else {
          status = 'failed'
          error = '回复失败，请重试；若持续失败，请检查模型配置与连接'
          this.logger.error({
            message: 'AI运行失败',
            runId: id,
            errorType: cause instanceof Error ? cause.name : 'unknown',
          })
        }
      } finally {
        // 工具执行期间继续使用发现时的连接，本次执行退出后再关闭。
        void mcp?.close().catch(() => this.logger.warn({ message: 'MCP 连接关闭失败', runId: id }))
      }

      protocol.finish(status)
      const result = await this.finish(
        prepared.run,
        status,
        error,
        checkpointId,
        interruptPart ? [...protocol.parts, interruptPart] : protocol.parts,
        protocol.usage,
        interrupt
      )
      for (const subscriber of channel.subscribers) this.write(subscriber, { type: 'run.finished', ...result })
    } catch {
      for (const subscriber of channel.subscribers) subscriber.destroy()
      this.logger.error({ message: '运行记录保存失败', runId: id })
    } finally {
      clearInterval(heartbeat)
      if (this.channels.get(id) === channel) this.channels.delete(id)
      if (channel.timer) clearTimeout(channel.timer)
      for (const subscriber of channel.subscribers) {
        if (!subscriber.destroyed && !subscriber.writableEnded) subscriber.end()
      }
      channel.subscribers.clear()
    }
  }

  /** 给运行挂一条新连接；已结束的执行直接回放快照 */
  async subscribe(id: string, response: Response) {
    const channel = this.channels.get(id)
    if (channel) return this.attach(channel, response)

    const event = await this.replay(id)
    const active = this.channels.get(id)
    if (active) return this.attach(active, response)
    if (!event) throw new ServiceException('暂时无法接回运行，请稍后重新连接', HttpStatus.SERVICE_UNAVAILABLE)

    response.status(200).set(SSE_HEADERS)
    response.flushHeaders()
    this.write(response, event)
    response.end()
  }

  /** 把一条响应接进运行，先补运行快照与当前内容，再接后续增量 */
  private attach(channel: RunChannel, response: Response) {
    // 有订阅者接入，取消宽限计时。
    if (channel.timer) {
      clearTimeout(channel.timer)
      channel.timer = null
    }

    response.status(200).set(SSE_HEADERS)
    response.flushHeaders()
    channel.subscribers.add(response)

    // 先补运行快照与已有内容，后续增量接在完整状态之后。
    this.write(response, channel.started)
    for (const part of channel.protocol.parts) {
      this.write(response, { type: 'message.part', messageId: channel.protocol.id, part })
    }

    const detach = () => {
      channel.subscribers.delete(response)
      this.pause(channel)
    }

    response.on('close', detach)
    response.on('error', detach)
  }

  /** 广播给本轮所有订阅者，没有订阅者时增量直接丢弃 */
  private publish(id: string, event: AgentStreamEvent) {
    const channel = this.channels.get(id)
    if (!channel) return

    for (const subscriber of channel.subscribers) this.write(subscriber, event)
  }

  /** 只往可写连接写事件，断开之后产生的增量直接丢弃 */
  private write(response: Response, event: AgentStreamEvent) {
    if (!response.destroyed && !response.writableEnded) {
      response.write(`data: ${JSON.stringify(event)}\n\n`)
    }
  }

  /** 无订阅者时进入宽限，到期仍无人接收才中止 */
  private pause(channel: RunChannel) {
    if (this.channels.get(channel.id) !== channel || channel.subscribers.size || channel.timer) return

    channel.timer = setTimeout(() => {
      channel.timer = null
      if (this.channels.get(channel.id) === channel && !channel.subscribers.size) {
        channel.controller.abort('disconnect')
      }
    }, CHAT_RESUME_GRACE_MS)

    channel.timer.unref()
  }

  /** 读取结束快照；仍在运行则返回空 */
  private async replay(id: string): Promise<AgentStreamEvent | null> {
    const run = await this.dataSource.getRepository(AiChatRun).findOneBy({ id })
    if (!run || run.status === 'running') return null

    const message = await this.dataSource.getRepository(AiChatMessage).findOneBy({ id: run.assistantMessageId })
    const session = await this.dataSource.getRepository(AiChatSession).findOneBy({ id: run.sessionId })
    if (!message || !session) return null

    return { type: 'run.finished', run, message, session }
  }

  /** 从成功检查点执行新输入，或从中断现场继续同一轮 */
  private async stream(
    prepared: PreparedChatRun,
    signal: AbortSignal,
    protocol: AgentProtocol,
    tools: StructuredToolInterface[]
  ) {
    const { run, userMessage, modelConfig, interaction } = prepared

    // 取检查点服务，本轮执行状态都写在会话对应的线程下。
    const saver = await this.checkpoints.get()
    signal.throwIfAborted()

    // 失败和停止的尝试不作为下一轮起点，没有成功检查点时从空线程开始。
    if (!interaction && !run.baseCheckpointId) await saver.deleteThread(run.sessionId)

    // 使用准备阶段冻结的模型配置，与执行期间改配置无关。
    const agent = createChatAgent(modelConfig, saver, tools)

    // 输入只取用户消息的正文段，重试时复用的也是同一条用户消息。
    const text = userMessage.parts
      .filter((part) => part.type === 'text')
      .map((part) => part.text)
      .join('\n')

    // 默认从成功检查点开始，没有则新建线程。
    let startCheckpoint = run.baseCheckpointId
    let input: { messages: HumanMessage[] } | Command = {
      messages: [new HumanMessage({ id: userMessage.id, content: text })],
    }

    // 用户提交反馈后，从中断现场恢复工具调用。
    if (interaction) {
      startCheckpoint = interaction.checkpointId
      input = new Command({ resume: { [interaction.interruptId]: interaction.decision } })
    }

    const stream = await agent.streamEvents(input as unknown as Parameters<typeof agent.streamEvents>[0], {
      version: 'v3',
      configurable: {
        thread_id: run.sessionId,
        ...(startCheckpoint ? { checkpoint_id: startCheckpoint } : {}),
      },
      context: run.context,
      signal,
      recursionLimit: 80,
      durability: 'sync',
    })

    void stream.output.catch(() => {})
    let checkpointId: string | null = null
    let lastSave = Date.now()
    for await (const event of stream) {
      // 每收到事件先检查取消，已停止的运行不再继续转换与落库。
      signal.throwIfAborted()

      // 根图检查点事件只读取持久化标识，其余运行时状态不进入业务记录。
      if (event.method === 'checkpoints' && event.params.namespace.length === 0) {
        const data = event.params.data as { id?: unknown } | null
        if (typeof data?.id === 'string' && data.id) checkpointId = data.id
      }

      // 交给协议转换成正文、思考、工具和规划内容段。
      protocol.accept(event)

      // 没间隔一段时间就把当前内容段落盘，崩溃或断线后历史里仍有部分回复。
      if (Date.now() - lastSave >= CHAT_SAVE_INTERVAL_MS) {
        await this.partial(run, protocol.parts)
        lastSave = Date.now()
      }
    }

    // 迭代结束仍需读取最终输出，让执行期错误在落库前抛出。
    await stream.output
    signal.throwIfAborted()

    // 没有新检查点说明本轮不能作为下一轮起点，按失败处理。
    if (!checkpointId) throw new Error('未找到本轮运行的最终检查点')
    if (!stream.interrupted) return { checkpointId }
    if (stream.interrupts.length !== 1) throw new Error('需要审批的工具调用数量应为一个')
    const { interruptId, payload } = stream.interrupts[0]
    const interrupt = { id: interruptId, value: payload }
    if (!isToolApprovalInterrupt(interrupt)) throw new Error('无法识别工具中断')
    return { checkpointId, interrupt }
  }
}
