import { useXConversations } from '@ant-design/x-sdk'
import type { ConversationData } from '@ant-design/x-sdk/es/x-conversations'
import { useCallback, useEffect, useRef, useState } from 'react'
import { addChatSession, deleteChatSession, listChatSessions, updateChatSession } from '@/apis/ai/chat'
import type { AgentSession } from '@/apis/ai/chat'

export interface ConversationState {
  blank: boolean
  running: boolean
}

interface ChatConversation extends ConversationData, ConversationState {
  session: AgentSession
  visited: boolean
}

/** 历史未加载完或还没有消息的会话视为空白，此时不允许再新建 */
function isBlank(conversation?: ChatConversation) {
  return !!conversation?.blank
}

/**
 * 用 SDK 的会话目录保存列表与当前选择
 * 搜索结果只补充目录元数据，已访问的会话保持挂载，切换会话才不会断开正在进行的运行
 */
export default function useConversations(visible: boolean) {
  // ---- 状态 ----
  const {
    conversations,
    activeConversationKey,
    setActiveConversationKey,
    addConversation,
    removeConversation,
    setConversation,
    getConversation,
  } = useXConversations({})

  const catalog = conversations as ChatConversation[]
  const [historyIds, setHistoryIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  const generationRef = useRef(0)
  const creatingRef = useRef(false)
  const liveRef = useRef(true)
  const activeRef = useRef(activeConversationKey)

  // ---- 目录 ----
  /** 写入目录项；已存在时只替换会话元数据，保留访问标记与运行摘要 */
  const updateSession = useCallback(
    (session: AgentSession) => {
      if (getConversation(session.id)) {
        setConversation(session.id, { key: session.id, session })
        return
      }

      addConversation({
        key: session.id,
        session,
        visited: false,
        blank: true,
        running: false,
      })
    },
    [getConversation, setConversation, addConversation]
  )

  /** 标记已访问并切换当前会话；ref 先于 SDK 状态更新，供尚未结束的请求判断 */
  const selectSession = useCallback(
    (id: string) => {
      if (!getConversation(id)) return

      setConversation(id, { key: id, visited: true })
      activeRef.current = id
      setActiveConversationKey(id)
    },
    [getConversation, setConversation, setActiveConversationKey]
  )

  /** 同步运行摘要；两个标记都没变就不写，避免每个文本增量都刷新整个目录 */
  const updateState = useCallback(
    (id: string, state: ConversationState) => {
      const current = getConversation(id) as ChatConversation | undefined
      if (!current) return

      const unchanged = current.blank === state.blank && current.running === state.running

      if (unchanged) return

      setConversation(id, { key: id, ...state })
    },
    [getConversation, setConversation]
  )

  /** 新建会话并选中；同步锁拦住创建状态尚未渲染时的重复点击 */
  const createSession = useCallback(async () => {
    if (creatingRef.current) return

    creatingRef.current = true
    setCreating(true)

    try {
      const session = await addChatSession()
      if (!liveRef.current) return

      updateSession(session)
      setHistoryIds((previous) => [session.id, ...previous])
      setTotal((value) => value + 1)
      setSearch('')
      selectSession(session.id)
      setError('')
    } catch (cause) {
      if (liveRef.current) setError(cause instanceof Error ? cause.message : '新建对话失败，请重试')
    } finally {
      creatingRef.current = false
      if (liveRef.current) setCreating(false)
    }
  }, [updateSession, selectSession])

  /** 拉取指定页的会话目录，并发时只接受最近一次请求的结果 */
  const listSession = useCallback(
    async (targetPage: number) => {
      const requestId = ++generationRef.current
      setLoading(true)

      try {
        const result = await listChatSessions({ page: targetPage, limit: 30, search: search || undefined })
        if (!liveRef.current || requestId !== generationRef.current) return

        result.items.forEach(updateSession)

        const ids = result.items.map((item) => item.id)
        setHistoryIds((previous) => (targetPage === 1 ? ids : [...new Set([...previous, ...ids])]))
        setTotal(result.meta.totalItems || 0)
        setPage(targetPage)
        setError('')

        if (activeRef.current) return

        if (ids[0]) selectSession(ids[0])
        else await createSession()
      } catch (cause) {
        if (!liveRef.current || requestId !== generationRef.current) return
        setError(cause instanceof Error ? cause.message : '加载失败')
      } finally {
        if (liveRef.current && requestId === generationRef.current) setLoading(false)
      }
    },
    [search, updateSession, selectSession, createSession]
  )

  // ---- 副作用 ----
  // 卸载后不再写状态
  useEffect(() => {
    liveRef.current = true

    return () => {
      liveRef.current = false
    }
  }, [])

  // 面板展开时延后加载，收起期间不请求
  useEffect(() => {
    if (!visible) return

    const timer = setTimeout(() => void listSession(1), 150)

    return () => clearTimeout(timer)
  }, [listSession, visible])

  // ---- 会话操作 ----
  /** 新建入口：当前会话仍是空白时不新建，创建锁读 ref 避免连点在渲染前穿透 */
  const add = async () => {
    const active = getConversation(activeRef.current) as ChatConversation | undefined

    if (loading || creatingRef.current || isBlank(active)) return

    await createSession()
  }

  /** 重命名会话，成功后只更新目录项 */
  const rename = async (id: string, title: string) => {
    const session = await updateChatSession(id, { title })

    if (liveRef.current && getConversation(id)) updateSession(session)
  }

  /** 删除会话；删掉当前会话时切到剩余第一条，目录空了就补一个空白会话 */
  const remove = async (id: string) => {
    await deleteChatSession(id)
    if (!liveRef.current) return

    removeConversation(id)
    setHistoryIds((previous) => previous.filter((key) => key !== id))
    setTotal((value) => Math.max(0, value - 1))

    if (activeRef.current !== id) return

    const next = catalog.find((item) => item.key !== id)

    if (next) {
      selectSession(next.key)
      return
    }

    setActiveConversationKey('')
    activeRef.current = ''
    await createSession()
  }

  // ---- 派生 ----
  const sessions = historyIds.flatMap((id) => {
    const session = catalog.find((item) => item.key === id)?.session
    return session ? [session] : []
  })
  const visited = catalog.filter((item) => item.visited).map((item) => item.session)
  const current = catalog.find((item) => item.key === activeConversationKey)
  const canCreate = !loading && !creating && !isBlank(current)
  const running = Object.fromEntries(catalog.map((item) => [item.key, item.running]))

  return {
    sessions,
    visited,
    current: current?.session,
    selected: activeConversationKey,
    running,
    search,
    setSearch,
    total,
    loading,
    creating,
    error,
    canCreate,
    add,
    rename,
    remove,
    reload: () => listSession(1),
    more: () => listSession(page + 1),
    updateSession,
    updateState,
    selectSession,
  }
}
