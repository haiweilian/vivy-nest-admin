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
} from '@/apis/ai/chat'
import { mergeAgentMessages } from '../helpers'
import type { ConversationState } from '../hooks/useConversations'
import { AgentChatProvider } from '../provider'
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

/** 服务端消息状态映射为气泡状态 */
function bubbleStatus(message: AgentMessage) {
  if (message.role === 'user') return 'local'
  if (message.status === 'complete') return 'success'
  if (message.status === 'failed') return 'error'
  if (message.status === 'cancelled') return 'abort'
  return 'updating'
}

/** 请求进行中与连接失败时占位的气泡消息，序号排在最后 */
function pendingMessage(sessionId: string, status: AgentMessage['status'], error: string | null): AgentMessage {
  return {
    id: 'pending',
    sessionId,
    runId: null,
    sequence: Number.MAX_SAFE_INTEGER,
    role: 'assistant',
    parts: [],
    status,
    error,
    createTime: new Date().toISOString(),
    updateTime: new Date().toISOString(),
  }
}

/** 每段会话拥有独立草稿、模型、运行和连接；隐藏只切换视图 */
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
  const sentDraftRef = useRef('')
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
      if ('resumeRunId' in params || 'respondRunId' in params) {
        const existing = current.find((item) => item.id === run?.assistantMessageId)
        if (existing) return existing
      }

      return pendingMessage(session.id, 'streaming', null)
    },
    requestFallback: (params, info) => {
      if ('resumeRunId' in params) {
        return info.messageInfo?.message ?? pendingMessage(session.id, 'failed', '连接失败')
      }

      if (liveRef.current) {
        setError(info.error.message || '连接中断，请重新加载')
        submissionRef.current = false
        setConnecting(false)
      }

      const message = info.messageInfo?.message

      return message && message.id !== 'pending' ? message : pendingMessage(session.id, 'failed', '连接失败')
    },
  })

  /**
   * 拉取服务端快照并与本地合并
   * 重载可能与流式更新同时发生，按更新时间合并，避免旧快照覆盖本地新内容
   * 已挂载的消息沿用原来的 SDK ID，重载后气泡、折叠状态与流式渲染不会被重建
   */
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

  /**
   * 订阅运行事件
   * run.started：服务端确认运行后才清掉本次提交的草稿，连接失败时保留用户输入；
   * 用户消息按服务端 ID 去重、按业务序号插入，不依赖事件到达位置
   * run.finished：同步结束快照并更新会话目录
   */
  useEffect(() => {
    return provider.subscribe((event) => {
      if (!liveRef.current) return

      if (event.type === 'run.started') {
        submissionRef.current = false
        setConnecting(false)
        setRun(event.run)

        if (event.run.status === 'running' && sentDraftRef.current) {
          const submitted = sentDraftRef.current
          sentDraftRef.current = ''
          setDraft((value) => (value === submitted ? '' : value))
        }

        setMessages((previous) => {
          if (previous.some((item) => item.message.id === event.userMessage.id)) return previous

          return [...previous, { id: event.userMessage.id, message: event.userMessage, status: 'local' as const }].sort(
            (a, b) => a.message.sequence - b.message.sequence
          )
        })
      } else if (event.type === 'run.finished') {
        submissionRef.current = false
        setConnecting(false)
        setRun(event.run)
        setStopping(false)
        onSession(event.session)
      }
    })
  }, [provider, setMessages, onSession, session.id])

  /**
   * 首次加载，并在卸载时释放资源
   * 收起面板与切换会话都不会卸载，只有真正卸载才中止流连接并清空 SDK 缓存
   */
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

  /**
   * 接回仍在进行的运行
   * 与发送共用同一条请求通路，由服务端补齐当前内容后再接增量
   * 每条运行只接一次，接不回来保留快照，交给用户重新加载或停止
   */
  useEffect(() => {
    if (run?.status !== 'running' || isRequesting) return
    if (resumedRef.current === run.id) return

    const target = messages.find((item) => item.message.id === run.assistantMessageId)
    if (!target) return

    resumedRef.current = run.id
    onReload(target.id, { resumeRunId: run.id })
  }, [run, isRequesting, messages, onReload])

  // 流式增长与阅读位置由 Bubble.List 维护，只在重新显示或主动跟随时回到底部
  useEffect(() => {
    if (visible && follow && !loading) listRef.current?.scrollTo({ top: 'bottom', behavior: 'instant' })
  }, [visible, follow, loading])

  // 指针设备上重新显示时聚焦输入框，光标落在末尾
  useEffect(() => {
    if (visible && !loading && window.matchMedia('(pointer: fine)').matches) senderRef.current?.focus({ cursor: 'end' })
  }, [visible, loading])

  const assistant = messages.find((item) => item.message.id === run?.assistantMessageId)
  const approval = assistant?.message.parts.find((part) => part.type === 'approval' && part.status === 'waiting')
  const question = assistant?.message.parts.find((part) => part.type === 'question' && part.status === 'waiting')
  const hasPendingInteraction = Boolean(approval || question)

  const running = run?.status === 'running'
  const busy = running || hasPendingInteraction || isRequesting
  const hasMessages = messages.some((item) => item.message.role === 'user') || isRequesting
  const blank = loading || !hasMessages

  const selected = models.find((item) => item.id === modelId) || models[0]
  const retryable = run && ['failed', 'cancelled'].includes(run.status)

  // 只向会话目录同步状态摘要，避免每个文本增量都刷新整个历史列表
  useEffect(() => {
    onState(session.id, { blank, running: busy })
  }, [session.id, blank, busy, onState])

  /** 发送消息；重试会新建一次服务端运行并保留旧回复，不走 SDK 的覆盖式重生成 */
  const send = (retry = false) => {
    if (busy || submissionRef.current || loading || !selected || (!retry && !draft.trim())) return

    submissionRef.current = true
    setConnecting(true)
    setError('')
    setFollow(true)
    listRef.current?.scrollTo({ top: 'bottom', behavior: 'instant' })
    sentDraftRef.current = retry ? '' : draft
    setMessages((previous) => previous.filter((item) => item.message.id !== 'pending'))

    onRequest({
      modelId: selected.id,
      clientRequestId: crypto.randomUUID(),
      ...(retry ? { retryRunId: run!.id } : { message: draft }),
    })
  }

  /** 停止只提交取消意图，继续接收最终快照；直接 abort 会丢掉服务端的收尾结果 */
  const stop = async () => {
    if (!run || stopping || (hasPendingInteraction && (isRequesting || submissionRef.current))) return

    setStopping(true)

    try {
      const result = await cancelChatRun(session.id, run.id)
      if (result.status === 'running') return
      await load(false)
    } catch {
      // 取消失败时回到可再次点击的状态，最终快照仍以流事件为准
    }

    setStopping(false)
  }

  /** 原助手消息接收中断恢复后的快照和后续增量。 */
  const respond = (data: { decisions: ChatApprovalDecision[] } | { answers: ChatQuestionAnswer[] }) => {
    if (!run || !assistant || isRequesting || stopping || submissionRef.current) return

    submissionRef.current = true
    resumedRef.current = null
    setConnecting(true)
    setError('')
    onReload(assistant.id, { respondRunId: run.id, ...data })
  }

  /** 组装气泡列表；pending 占位只在请求进行中显示，操作栏只出现在非流式的助手回复上 */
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
            onRetry={retryable && run.assistantMessageId === item.id ? () => send(true) : undefined}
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
              <Button size="small" disabled={isRequesting} onClick={() => void load()}>
                重新加载
              </Button>
            }
          />
        ) : null}

        {running && !isRequesting ? (
          <Alert
            type="info"
            title="上次回复尚未收尾，可停止或重新加载已保存的消息"
            action={
              <Button size="small" onClick={() => void load()}>
                重新加载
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
            onDecide={(decision) => respond({ decisions: [{ id: approval.id, decision }] })}
            onStop={() => void stop()}
          />
        ) : question?.type === 'question' ? (
          <ComposerQuestion
            key={question.id}
            question={question}
            busy={isRequesting || connecting || stopping}
            onAnswer={(answers) => respond({ answers })}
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
            onSend={() => send()}
            onStop={() => void stop()}
          >
            <ModelPicker models={models} value={selected?.id || ''} disabled={connecting} onChange={setModelId} />
          </Composer>
        )}
      </div>
    </div>
  )
}
