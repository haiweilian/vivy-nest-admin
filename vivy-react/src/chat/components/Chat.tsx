import { ArrowDownOutlined, LoadingOutlined } from '@ant-design/icons'
import { Bubble, Sender } from '@ant-design/x'
import type { BubbleListProps, BubbleListRef } from '@ant-design/x/es/bubble'
import { useXChat } from '@ant-design/x-sdk'
import type { SSEOutput } from '@ant-design/x-sdk/es/x-stream'
import { Alert, Button, Skeleton } from 'antd'
import type { GetRef } from 'antd'
import { useCallback, useEffect, useRef, useState } from 'react'
import { cancelChatRun, listChatMessage } from '@/apis/ai/chat'
import type {
  AgentMessage,
  AgentModel,
  AgentRun,
  AgentSession,
  ChatApprovalDecision,
  ChatQuestionAnswer,
  ChatRunParams,
  NewChatRunParams,
} from '@/apis/ai/chat'
import { formatDateTime } from '@/utils/date'
import { mergeAgentMessages } from '../helpers'
import type { ConversationState } from '../hooks/useConversations'
import { AgentChatProvider, ChatRequestRejected } from '../provider'
import Composer from './composer/Composer'
import ComposerApproval from './composer/ComposerApproval'
import ComposerQuestion from './composer/ComposerQuestion'
import ModelPicker from './composer/ModelPicker'
import Footer from './message/Footer'
import Message from './message/Message'
import Welcome from './Welcome'
import './chat.less'

interface Props {
  session: AgentSession
  models: AgentModel[]
  visible: boolean
  onSession: (session: AgentSession) => void
  onState: (id: string, state: ConversationState) => void
}

const roles: BubbleListProps['role'] = {
  user: {
    placement: 'end',
    variant: 'filled',
    className: 'chat-user',
    styles: {
      root: { padding: 0 },
      content: { padding: '12px 16px', borderRadius: 18 },
      footer: { marginTop: 8 },
    },
    contentRender: (value: AgentMessage) => <Message message={value} />,
  },
  assistant: {
    placement: 'start',
    variant: 'borderless',
    className: 'chat-assistant',
    styles: {
      root: { padding: 0 },
      content: { padding: 0, borderRadius: 0 },
      footer: { marginTop: 8 },
    },
    contentRender: (value: AgentMessage) => <Message message={value} />,
    loadingRender: () => (
      <div className="chat-trace-line" role="status">
        <LoadingOutlined spin />
        思考中…
      </div>
    ),
  },
}

/** 将消息状态转换为气泡状态 */
function bubbleStatus(message: AgentMessage) {
  if (message.role === 'user') return 'local'
  if (message.status === 'complete') return 'success'
  if (message.status === 'failed') return 'error'
  if (message.status === 'cancelled') return 'abort'
  return 'updating'
}

/** 创建请求中或连接失败的占位气泡 */
function pendingMessage(sessionId: string, status: AgentMessage['status'], error: string | null): AgentMessage {
  const now = formatDateTime(new Date())
  return {
    id: 'pending',
    sessionId,
    runId: null,
    sequence: Number.MAX_SAFE_INTEGER,
    role: 'assistant',
    parts: [],
    status,
    error,
    createTime: now,
    updateTime: now,
  }
}

/** 管理单个会话的消息、草稿和运行状态 */
export default function Chat({ session, models, visible, onSession, onState }: Props) {
  const [draft, setDraft] = useState('')
  const [modelId, setModelId] = useState('')
  const [run, setRun] = useState<AgentRun | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [stopping, setStopping] = useState(false)
  const [follow, setFollow] = useState(true)
  const listRef = useRef<BubbleListRef>(null)
  const senderRef = useRef<GetRef<typeof Sender>>(null)
  const liveRef = useRef(true)
  const submissionRef = useRef(false)
  const unconfirmedRunRef = useRef<NewChatRunParams | null>(null)
  const resumedRef = useRef<string | null>(null)

  const [provider] = useState(() => new AgentChatProvider(session.id))
  const { messages, setMessages, onRequest, onReload, isRequesting } = useXChat<
    AgentMessage,
    AgentMessage,
    ChatRunParams,
    SSEOutput
  >({
    provider,
    conversationKey: session.id,
    requestPlaceholder: (params, { messages: current }) => {
      // 续流、审批和答题时复用原助手气泡
      if (params.action === 'resume' || params.action === 'approval' || params.action === 'question') {
        const existing = current.find((item) => item.id === run?.assistantMessageId)
        if (existing) return existing
      }

      return pendingMessage(session.id, 'streaming', null)
    },
    requestFallback: (params, info) => {
      if (liveRef.current) {
        if (
          info.error instanceof ChatRequestRejected &&
          (params.action === 'send' || params.action === 'retry') &&
          params.clientRequestId === unconfirmedRunRef.current?.clientRequestId
        ) {
          unconfirmedRunRef.current = null
        }
        setError(info.error.message || '连接中断，请重新连接')
        submissionRef.current = false
        setConnecting(false)
      }

      const message = info.messageInfo?.message

      return message && message.id !== 'pending' ? message : pendingMessage(session.id, 'failed', '连接失败')
    },
  })

  /** 加载会话快照并合并本地消息 */
  const load = useCallback(
    async (showLoading = true) => {
      if (showLoading) setLoading(true)

      try {
        const result = await listChatMessage(session.id)
        if (!liveRef.current) return null

        setMessages((previous) => {
          const merged = mergeAgentMessages(
            previous.filter((item) => item.message.id !== 'pending').map((item) => item.message),
            result.messages
          )

          const unchanged =
            merged.length === previous.length && merged.every((item, index) => item === previous[index].message)
          if (unchanged) return previous

          return merged.map((item) => ({
            id: previous.find((old) => old.message.id === item.id)?.id || item.id,
            message: item,
            status: bubbleStatus(item),
          }))
        })

        setRun(result.latestRun)
        setModelId((current) => current || result.latestRun?.modelId || '')
        onSession(result.session)
        setError('')
        setConnecting(false)
        submissionRef.current = false
        return result
      } catch (cause) {
        if (liveRef.current) setError(cause instanceof Error ? cause.message : '历史加载失败')
        return null
      } finally {
        if (liveRef.current) setLoading(false)
      }
    },
    [session.id, setMessages, onSession]
  )

  /** 处理运行开始和结束事件 */
  useEffect(() => {
    return provider.subscribe((event) => {
      if (!liveRef.current || (event.type !== 'run.started' && event.type !== 'run.finished')) return

      submissionRef.current = false
      setConnecting(false)
      setError('')
      setRun(event.run)

      // 确认当前提交并清理已发送的草稿
      const submitted = unconfirmedRunRef.current
      unconfirmedRunRef.current = null
      if (submitted?.action === 'send') {
        setDraft((value) => (value === submitted.message ? '' : value))
      }

      if (event.type === 'run.started') {
        const { userMessage } = event
        setMessages((previous) => {
          if (previous.some((item) => item.message.id === userMessage.id)) return previous

          return [...previous, { id: userMessage.id, message: userMessage, status: 'local' as const }].sort(
            (a, b) => a.message.sequence - b.message.sequence
          )
        })
      }

      if (event.type === 'run.finished') {
        setStopping(false)
        onSession(event.session)
        if (submitted?.action === 'send') void load()
      }
    })
  }, [provider, setMessages, onSession, load])

  /** 首次加载会话，卸载时断开连接并清空消息缓存 */
  useEffect(() => {
    liveRef.current = true

    const initial = setTimeout(() => void load(), 0)

    return () => {
      clearTimeout(initial)
      liveRef.current = false
      if (provider.request.isRequesting) provider.request.abort()
      setMessages([])
    }
  }, [load, provider, setMessages])

  /** 会话可见且开启跟随时滚动到底部 */
  useEffect(() => {
    if (visible && follow && !loading) listRef.current?.scrollTo({ top: 'bottom', behavior: 'instant' })
  }, [visible, follow, loading])

  /** 鼠标等精确指针设备上，显示会话时聚焦输入框 */
  useEffect(() => {
    if (visible && !loading && window.matchMedia('(pointer: fine)').matches) senderRef.current?.focus({ cursor: 'end' })
  }, [visible, loading])

  const assistant = messages.find((item) => item.message.id === run?.assistantMessageId)
  const approval = assistant?.message.parts.find((part) => part.type === 'approval' && part.status === 'waiting')
  const question = assistant?.message.parts.find((part) => part.type === 'question' && part.status === 'waiting')
  const hasPendingInteraction = Boolean(approval || question)

  const running = run?.status === 'running'
  const retryable = run && ['failed', 'cancelled'].includes(run.status)
  const selected = models.find((item) => item.id === modelId) || models[0]

  const busy = running || hasPendingInteraction || isRequesting
  const hasMessages = messages.some((item) => item.message.role === 'user') || isRequesting
  const canStartRun = !loading && !running && !hasPendingInteraction

  /** 向会话列表同步空白和忙碌状态 */
  const blank = loading || !hasMessages
  useEffect(() => {
    onState(session.id, { blank, running: busy })
  }, [session.id, blank, busy, onState])

  /** 检查是否正在提交或接收消息流 */
  const hasActiveRequest = useCallback(() => isRequesting || submissionRef.current, [isRequesting])

  /** 标记提交中，防止重复提交 */
  const beginSubmission = () => {
    submissionRef.current = true
    setConnecting(true)
    setError('')
  }

  /** 清理旧占位并开启新运行的消息流 */
  const openNewRunStream = (params: NewChatRunParams) => {
    beginSubmission()
    unconfirmedRunRef.current = params
    setFollow(true)
    listRef.current?.scrollTo({ top: 'bottom', behavior: 'instant' })
    setMessages((previous) => previous.filter((item) => item.message.id !== 'pending'))
    onRequest(params)
  }

  /** 发送当前草稿 */
  const send = () => {
    if (!canStartRun || hasActiveRequest()) return
    if (!selected || !draft.trim()) return

    const unconfirmed = unconfirmedRunRef.current
    const sameMessage =
      unconfirmed?.action === 'send' && unconfirmed.modelId === selected.id && unconfirmed.message === draft
    openNewRunStream({
      action: 'send',
      modelId: selected.id,
      message: draft,
      clientRequestId: sameMessage ? unconfirmed.clientRequestId : crypto.randomUUID(),
    })
  }

  /** 请求取消运行并接收最终结果 */
  const stop = async () => {
    if (!run || stopping) return
    if (hasPendingInteraction && hasActiveRequest()) return

    setStopping(true)

    try {
      const result = await cancelChatRun(session.id, run.id)
      if (result.status === 'running') return
      await load(false)
    } catch {
      // 取消失败后允许再次停止
    }

    setStopping(false)
  }

  /** 复用原用户消息重新生成回复 */
  const retry = () => {
    if (!canStartRun || hasActiveRequest()) return
    if (!selected || !retryable) return

    const unconfirmed = unconfirmedRunRef.current
    const sameRun =
      unconfirmed?.action === 'retry' && unconfirmed.modelId === selected.id && unconfirmed.runId === run.id
    openNewRunStream({
      action: 'retry',
      runId: run.id,
      modelId: selected.id,
      clientRequestId: sameRun ? unconfirmed.clientRequestId : crypto.randomUUID(),
    })
  }

  /** 续接进行中的运行并更新原助手气泡 */
  const resume = useCallback(() => {
    if (hasActiveRequest()) return
    if (run?.status !== 'running' || !assistant) return
    if (unconfirmedRunRef.current || resumedRef.current === run.id) return

    resumedRef.current = run.id
    onReload(assistant.id, { action: 'resume', runId: run.id })
  }, [run, assistant, hasActiveRequest, onReload])

  useEffect(() => {
    resume()
  }, [resume])

  /** 重发未确认的请求，或刷新快照后续流 */
  const reconnect = () => {
    if (hasActiveRequest()) return

    const unconfirmed = unconfirmedRunRef.current
    if (unconfirmed) {
      openNewRunStream(unconfirmed)
      return
    }

    resumedRef.current = null
    void load()
  }

  /** 提交当前审批决定 */
  const submitApproval = (decision: ChatApprovalDecision) => {
    if (stopping || hasActiveRequest()) return
    if (!run || !assistant || !approval) return

    beginSubmission()
    resumedRef.current = null
    onReload(assistant.id, { action: 'approval', runId: run.id, decision })
  }

  /** 提交当前问答的所有答案 */
  const submitQuestion = (answers: ChatQuestionAnswer[]) => {
    if (stopping || hasActiveRequest()) return
    if (!run || !assistant || !question) return

    beginSubmission()
    resumedRef.current = null
    onReload(assistant.id, { action: 'question', runId: run.id, answers })
  }

  /** 组装消息气泡和回复操作栏 */
  const items = messages
    .filter(({ message: item }) => item.id !== 'pending' || isRequesting)
    .map(({ id, message: item, status }) => ({
      key: id,
      role: item.role,
      content: item,
      status,
      streaming: item.status === 'streaming',
      loading: isRequesting && item.role === 'assistant' && item.status === 'streaming' && !item.parts.length,
      footer:
        item.role === 'assistant' &&
        item.id !== 'pending' &&
        item.status !== 'streaming' &&
        !(hasPendingInteraction && item.id === assistant?.message.id) ? (
          <Footer
            value={item}
            retryDisabled={busy || !selected}
            onRetry={retryable && run.assistantMessageId === item.id ? retry : undefined}
          />
        ) : undefined,
    }))

  return (
    <div className="chat-session" style={{ display: visible ? 'flex' : 'none' }}>
      <div className="chat-message-area">
        {!messages.length ? (
          <div className="chat-empty">
            {loading ? (
              <div className="chat-history-loading">
                <Skeleton active title={{ width: '55%' }} paragraph={{ rows: 3 }} />
              </div>
            ) : (
              <Welcome disabled={!models.length} onSelect={setDraft} />
            )}
          </div>
        ) : null}

        <Bubble.List
          ref={listRef}
          className="chat-messages"
          classNames={{ scroll: 'chat-scroll' }}
          role={roles}
          autoScroll
          onScroll={(event) => {
            setFollow(Math.abs(event.currentTarget.scrollTop) < 64)
          }}
          items={items}
        />

        {!follow ? (
          <Button
            className="chat-latest"
            aria-label="回到最新消息"
            title="回到最新消息"
            icon={<ArrowDownOutlined />}
            onClick={() => {
              listRef.current?.scrollTo({ top: 'bottom', behavior: 'instant' })
              setFollow(true)
            }}
          ></Button>
        ) : null}
      </div>

      <div className="chat-input">
        {error ? (
          <Alert
            type="warning"
            title={error}
            action={
              <Button size="small" disabled={isRequesting || connecting} onClick={reconnect}>
                重新连接
              </Button>
            }
          />
        ) : null}

        {running && !isRequesting && !error ? (
          <Alert
            type="info"
            title="上次回复尚未收尾，可重新连接或停止回复"
            action={
              <Button size="small" onClick={reconnect}>
                重新连接
              </Button>
            }
          />
        ) : null}

        {stopping ? <div className="chat-input-hint">正在停止，等待服务端收尾…</div> : null}

        {!hasPendingInteraction && !models.length ? (
          <Alert type="info" title="暂无启用模型，请联系管理员配置并启用模型" />
        ) : null}

        {approval?.type === 'approval' ? (
          <ComposerApproval
            key={approval.id}
            approval={approval}
            busy={isRequesting || connecting || stopping}
            onSubmit={submitApproval}
            onStop={() => void stop()}
          />
        ) : question?.type === 'question' ? (
          <ComposerQuestion
            key={question.id}
            question={question}
            busy={isRequesting || connecting || stopping}
            onSubmit={submitQuestion}
            onStop={() => void stop()}
          />
        ) : (
          <Composer
            senderRef={senderRef}
            value={draft}
            onChange={setDraft}
            disabled={loading || !selected}
            connecting={connecting}
            running={running}
            busy={busy}
            stopping={stopping}
            onSend={send}
            onStop={() => void stop()}
          >
            <ModelPicker models={models} value={selected?.id || ''} disabled={connecting} onChange={setModelId} />
          </Composer>
        )}
      </div>
    </div>
  )
}
