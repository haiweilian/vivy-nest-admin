import { AbstractChatProvider, XRequest } from '@ant-design/x-sdk'
import type { TransformMessage } from '@ant-design/x-sdk/es/chat-providers/AbstractChatProvider'
import type { SSEOutput } from '@ant-design/x-sdk/es/x-stream'
import type { AgentMessage, AgentStreamEvent, ChatRunParams } from '@/apis/ai/chat'
import { listChatModels } from '@/apis/ai/chat'
import { getToken } from '@/utils/auth'
import { applyAgentEvent } from './helpers'

/** 每个会话单独的 Provider；SDK 只维护一份完整消息集合 */
export class AgentChatProvider extends AbstractChatProvider<AgentMessage, ChatRunParams, SSEOutput> {
  private current?: AgentMessage

  private finished = false

  private onEvent?: (event: AgentStreamEvent) => void

  constructor(sessionId: string) {
    super({
      request: XRequest<ChatRunParams, SSEOutput, AgentMessage>(`${BASE_URL}/ai/chat/sessions/${sessionId}/runs`, {
        manual: true,
        streamTimeout: 210_000,
        retryTimes: 0,
        /**
         * 按请求里的运行 ID 选择对应地址，并构造对应的请求体
         * 各动作共用同一套分帧与消息累积；传输层不自动重发，SDK 传入的 AbortSignal 原样保留
         * 非流式响应转成业务错误抛出，登录失效沿用项目现有处理入口
         */
        fetch: async (baseURL, options) => {
          const params = JSON.parse(String(options.body)) as ChatRunParams

          let url = String(baseURL)
          let body: object | undefined
          if ('retryRunId' in params) {
            url = `${baseURL}/${params.retryRunId}/retry`
            body = { modelId: params.modelId, clientRequestId: params.clientRequestId }
          } else if ('resumeRunId' in params) {
            url = `${baseURL}/${params.resumeRunId}/resume`
          } else if ('respondRunId' in params) {
            const { respondRunId, ...data } = params
            url = `${baseURL}/${respondRunId}/respond`
            body = data
          } else {
            body = params
          }

          const response = await fetch(url, {
            ...options,
            body: JSON.stringify(body),
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${getToken() || ''}`,
            },
          })

          if (response.ok && response.headers.get('content-type')?.includes('text/event-stream')) {
            return response
          }

          const error = await response.json().catch(() => ({ message: '回复连接失败，请重试' }))
          if (error.code === 401) await listChatModels()
          throw new Error(error.message || '回复连接失败，请重试')
        },
      }),
    })
  }

  /** 订阅运行事件，组件据此同步运行状态，不直接改写 Provider 内部消息 */
  subscribe(listener: (event: AgentStreamEvent) => void) {
    this.onEvent = listener

    return () => {
      if (this.onEvent === listener) this.onEvent = undefined
    }
  }

  /** 重置单次请求的累积状态，由服务端首帧快照重建助手消息 */
  transformParams(params: Partial<ChatRunParams>): ChatRunParams {
    this.current = undefined
    this.finished = false
    return params as ChatRunParams
  }

  /** 用户消息以服务端确认的业务记录为准，本地不预插 */
  transformLocalMessage(): AgentMessage[] {
    return []
  }

  /**
   * 把每个 SSE 事件累积成一条完整的助手消息
   * HTTP 流关闭时应已收到结束快照，否则视为断流
   * 心跳没有 data，直接沿用上一条消息
   */
  transformMessage({ chunk, originMessage }: TransformMessage<AgentMessage, SSEOutput>): AgentMessage {
    if (!chunk) {
      if (!this.finished) throw new Error('回复连接中断，请重新加载已保存的消息')
      return this.current!
    }

    if (!chunk.data) return originMessage || this.current!

    const event = JSON.parse(chunk.data) as AgentStreamEvent

    if (event.type === 'run.started') {
      this.current = event.assistantMessage
    } else if (this.current) {
      this.current = applyAgentEvent([this.current], event)[0]
    } else if (event.type === 'run.finished') {
      this.current = event.message
    }

    if (event.type === 'run.finished') this.finished = true

    // SDK 更新期间不嵌套写入自身消息，事件改在本次更新后交给组件
    queueMicrotask(() => this.onEvent?.(event))

    return this.current!
  }
}
