import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { Button, Input, Popconfirm, Space, Spin, theme, Tooltip } from 'antd'
import { useState } from 'react'
import type { CSSProperties } from 'react'
import type { AgentSession } from '@/apis/ai/chat'
import { Message } from '@/components/App'
import { formatDateTime, parseDateTime } from '@/utils/date'
import './history.less'

const dateFormatter = new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit' })

function sessionDate(session: AgentSession) {
  return parseDateTime(session.lastMessageAt ?? session.createTime)
}

interface Props {
  sessions: AgentSession[]
  current?: string
  running: Record<string, boolean>
  loading: boolean
  search: string
  total: number
  canCreate: boolean
  creating: boolean
  onSearch: (value: string) => void
  onSelect: (id: string) => void
  onAdd: () => void
  onMore: () => void
  onRename: (id: string, title: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

/** 历史列表：原行重命名，失败保留输入；删除需停止并确认 */
export default function History(props: Props) {
  const { token } = theme.useToken()
  const [editing, setEditing] = useState('')
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (saving || !title.trim()) return
    setSaving(true)
    try {
      await props.onRename(editing, title.trim())
      setEditing('')
    } catch (error) {
      Message.error(error instanceof Error ? error.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="chat-history"
      style={
        {
          '--chat-history-bg': token.colorBgContainer,
          '--chat-history-hover': token.colorFillTertiary,
          '--chat-history-selected': token.colorFillSecondary,
          '--chat-history-muted': token.colorTextSecondary,
          '--chat-history-focus': token.colorPrimary,
          '--chat-history-error': token.colorError,
        } as CSSProperties
      }
    >
      <div className="chat-history-heading">对话历史</div>
      <div className="chat-history-tools">
        <Input
          prefix={<SearchOutlined />}
          aria-label="搜索对话"
          placeholder="搜索对话…"
          value={props.search}
          allowClear
          onChange={(event) => props.onSearch(event.target.value)}
        />
        <Tooltip title={props.canCreate ? '新建对话' : '当前是新对话，发送消息后可再新建'}>
          <Button
            type="text"
            icon={<PlusOutlined />}
            aria-label="新建对话"
            disabled={!props.canCreate}
            loading={props.creating}
            onClick={props.onAdd}
          />
        </Tooltip>
      </div>
      <div className="chat-history-list">
        {props.sessions.map((session) => (
          <div
            key={session.id}
            className={[
              'chat-history-row',
              session.id === props.current ? 'selected' : '',
              editing === session.id ? 'editing' : '',
            ].join(' ')}
          >
            {editing === session.id ? (
              <div className="chat-history-edit">
                <Input
                  autoFocus
                  aria-label="对话名称"
                  value={title}
                  maxLength={100}
                  disabled={saving}
                  onChange={(event) => setTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing || event.keyCode === 229) return
                    if (event.key === 'Escape') {
                      event.preventDefault()
                      event.stopPropagation()
                      setEditing('')
                    } else if (event.key === 'Enter') void save()
                  }}
                  suffix={
                    <Space size={2}>
                      <Button
                        type="text"
                        size="small"
                        icon={<CheckOutlined />}
                        aria-label="保存名称"
                        loading={saving}
                        onClick={() => void save()}
                      />
                      <Button
                        type="text"
                        size="small"
                        icon={<CloseOutlined />}
                        aria-label="取消编辑"
                        disabled={saving}
                        onClick={() => setEditing('')}
                      />
                    </Space>
                  }
                />
              </div>
            ) : (
              <>
                <Button
                  type="text"
                  className="chat-history-title"
                  aria-current={session.id === props.current ? true : undefined}
                  onClick={() => props.onSelect(session.id)}
                >
                  <span>
                    {session.title}
                    {props.running[session.id] ? ' · 回复中' : ''}
                  </span>
                </Button>
                <div className="chat-history-meta">
                  <time
                    className="chat-history-date"
                    title={formatDateTime(session.lastMessageAt ?? session.createTime)}
                  >
                    {dateFormatter.format(sessionDate(session))}
                  </time>
                  <div className="chat-history-actions">
                    <Tooltip title="重命名">
                      <Button
                        type="text"
                        size="small"
                        className="chat-history-action"
                        icon={<EditOutlined />}
                        aria-label="重命名对话"
                        onClick={() => {
                          setEditing(session.id)
                          setTitle(session.title)
                        }}
                      />
                    </Tooltip>
                    <Popconfirm
                      title="确认删除此对话？"
                      description={props.running[session.id] ? '请先停止当前回复' : '删除后不再显示于历史列表'}
                      disabled={props.running[session.id]}
                      onConfirm={() => props.onDelete(session.id)}
                    >
                      <Button
                        type="text"
                        size="small"
                        className="chat-history-action"
                        danger
                        icon={<DeleteOutlined />}
                        aria-label="删除对话"
                        disabled={props.running[session.id]}
                      />
                    </Popconfirm>
                  </div>
                </div>
              </>
            )}
          </div>
        ))}
        {props.loading ? <Spin /> : null}
        {!props.loading && !props.sessions.length ? <p className="chat-muted">暂无对话</p> : null}
        {props.sessions.length < props.total ? (
          <Button block type="text" onClick={props.onMore}>
            加载更多
          </Button>
        ) : null}
      </div>
    </div>
  )
}
