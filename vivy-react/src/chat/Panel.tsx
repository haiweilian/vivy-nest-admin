import { DownOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons'
import { Alert, Button, Popover, Skeleton, theme, Tooltip } from 'antd'
import { useEffect, useState } from 'react'
import { listChatModels } from '@/apis/ai/chat'
import type { AgentModel } from '@/apis/ai/chat'
import { Message } from '@/components/App'
import Chat from './components/Chat'
import History from './components/History'
import useConversations from './hooks/useConversations'

/** 全局悬浮面板，页面导航与收起不卸载正在运行的会话 */
export default function ChatPanel({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { token } = theme.useToken()
  const chat = useConversations(visible)
  const [models, setModels] = useState<AgentModel[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)

  useEffect(() => {
    if (!visible) return
    let live = true
    void listChatModels()
      .then((items) => {
        if (live) setModels(items)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [visible])

  const add = async () => {
    await chat.add()
    setHistoryOpen(false)
  }

  const select = (id: string) => {
    chat.selectSession(id)
    setHistoryOpen(false)
  }

  return (
    <div
      className="chat-widget-shell"
      style={
        {
          '--chat-bg': token.colorBgContainer,
          '--chat-border': token.colorBorderSecondary,
          '--chat-input-border': token.colorBorder,
          '--chat-panel-shadow':
            token.colorBgContainer === '#ffffff'
              ? '0 16px 48px rgb(0 0 0 / 12%), 0 3px 12px rgb(0 0 0 / 5%)'
              : '0 16px 48px rgb(0 0 0 / 35%)',
          display: visible ? undefined : 'none',
          '--chat-text': token.colorText,
          '--chat-muted': token.colorTextSecondary,
          '--chat-soft': token.colorFillAlter,
          '--chat-link': token.colorLink,
          '--chat-link-hover': token.colorLinkHover,
        } as React.CSSProperties
      }
    >
      <section
        id="vivy-chat-panel"
        role="dialog"
        aria-label="AI助手"
        aria-modal={false}
        className="chat-panel"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.defaultPrevented && !historyOpen) onClose()
        }}
      >
        <header className="chat-header">
          <Popover
            trigger="click"
            placement="bottomLeft"
            open={historyOpen}
            onOpenChange={setHistoryOpen}
            content={
              <History
                sessions={chat.sessions}
                current={chat.selected}
                running={chat.running}
                loading={chat.loading}
                search={chat.search}
                total={chat.total}
                canCreate={chat.canCreate}
                creating={chat.creating}
                onSearch={chat.setSearch}
                onSelect={select}
                onAdd={() => void add()}
                onMore={() => void chat.more()}
                onRename={async (id, title) => {
                  await chat.rename(id, title)
                  Message.success('名称已更新')
                }}
                onDelete={async (id) => {
                  await chat.remove(id)
                  setHistoryOpen(false)
                  Message.success('对话已删除')
                }}
              />
            }
          >
            <Button type="text" className="chat-heading" disabled={chat.loading && !chat.current}>
              <span className="chat-heading-text">{chat.current?.title || 'AI助手'}</span> <DownOutlined />
            </Button>
          </Popover>
          <div className="chat-header-actions">
            <Tooltip title={chat.canCreate ? '新建对话' : '当前已是新对话'}>
              <Button
                type="text"
                aria-label="新建对话"
                loading={chat.creating}
                disabled={!chat.canCreate}
                icon={<PlusOutlined />}
                onClick={() => void add()}
              />
            </Tooltip>
            <Tooltip title="收起">
              <Button type="text" aria-label="收起聊天" icon={<MinusOutlined />} onClick={onClose} />
            </Tooltip>
          </div>
        </header>

        {chat.error ? (
          <Alert
            type="error"
            title={chat.error}
            action={
              <Button size="small" onClick={() => void chat.reload()}>
                重新加载
              </Button>
            }
          />
        ) : null}

        {!chat.current ? (
          <div className="chat-initial">
            <Skeleton active paragraph={{ rows: 3 }} title={{ width: '65%' }} />
          </div>
        ) : null}

        {chat.visited.map((session) => (
          <Chat
            key={session.id}
            session={session}
            models={models}
            visible={visible && session.id === chat.selected}
            onSession={chat.updateSession}
            onState={chat.updateState}
          />
        ))}
      </section>
    </div>
  )
}
