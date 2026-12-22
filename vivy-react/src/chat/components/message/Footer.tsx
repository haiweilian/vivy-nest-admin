import { CopyOutlined, ReloadOutlined } from '@ant-design/icons'
import { Alert, Button, Space, Tooltip } from 'antd'
import { memo } from 'react'
import type { AgentMessage } from '@/apis/ai/chat'
import { Message } from '@/components/App'

interface Props {
  value: AgentMessage
  retryDisabled: boolean
  onRetry?: () => void
}

/** 完成后的回复状态与操作，重试仍由会话组件发起服务端运行 */
export default memo(function Footer({ value, retryDisabled, onRetry }: Props) {
  const text = value.parts
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('\n')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      Message.success('已复制')
    } catch {
      Message.error('复制失败，请手动选择正文')
    }
  }

  return (
    <>
      {value.error ? <Alert type="error" title={value.error} /> : null}
      <Space align="center" size={4}>
        {value.status === 'cancelled' ? <span className="chat-muted">回复已停止</span> : null}
        {text ? (
          <Tooltip title="复制回复正文">
            <Button
              size="small"
              type="text"
              aria-label="复制回复正文"
              icon={<CopyOutlined />}
              onClick={() => void copy()}
            />
          </Tooltip>
        ) : null}
        {onRetry ? (
          <Button size="small" type="text" disabled={retryDisabled} icon={<ReloadOutlined />} onClick={onRetry}>
            重试
          </Button>
        ) : null}
      </Space>
    </>
  )
})
