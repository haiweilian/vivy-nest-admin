import { RobotOutlined } from '@ant-design/icons'
import { useAccess } from '@umijs/max'
import { Button, Spin, theme } from 'antd'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import './index.less'

const ChatPanel = lazy(() => import('./Panel'))

/** 登录布局中的全局助手入口；首次打开加载聊天，收起保留连接与草稿 */
export default function ChatWidget() {
  const { token } = theme.useToken()
  const { hasPermission } = useAccess()
  const [opened, setOpened] = useState(false)
  const [mounted, setMounted] = useState(false)
  const launcherRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (mounted && !opened) launcherRef.current?.focus()
  }, [mounted, opened])

  if (!hasPermission('ai:chat:use')) return null

  return (
    <>
      {!opened ? (
        <Button
          ref={launcherRef}
          className="chat-launcher"
          icon={<RobotOutlined />}
          aria-expanded={false}
          aria-controls="vivy-chat-panel"
          onClick={() => {
            setMounted(true)
            setOpened(true)
          }}
        >
          AI助手
        </Button>
      ) : null}
      {mounted ? (
        <Suspense
          fallback={
            opened ? (
              <div className="chat-widget-shell">
                <div
                  className="chat-panel chat-loading"
                  style={{
                    background: token.colorBgContainer,
                    color: token.colorText,
                    borderColor: token.colorBorderSecondary,
                  }}
                >
                  <Spin size="small" />
                  正在打开助手…
                </div>
              </div>
            ) : null
          }
        >
          <ChatPanel visible={opened} onClose={() => setOpened(false)} />
        </Suspense>
      ) : null}
    </>
  )
}
