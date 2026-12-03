import { ArrowUpOutlined, LoadingOutlined } from '@ant-design/icons'
import { Sender } from '@ant-design/x'
import { Button } from 'antd'
import type { GetRef } from 'antd'
import type { ReactNode, Ref } from 'react'
import './composer.less'

interface Props {
  senderRef: Ref<GetRef<typeof Sender>>
  value: string
  disabled: boolean
  connecting: boolean
  busy: boolean
  running: boolean
  stopping: boolean
  onChange: (value: string) => void
  onSend: () => void
  onStop: () => void
  /** 左侧选择器，顺序与具体控件由调用方决定 */
  children?: ReactNode
}

/** 输入外壳与发送/停止控件；不认识模型、技能等具体选择器 */
export default function Composer({
  senderRef,
  value,
  disabled,
  connecting,
  busy,
  running,
  stopping,
  onChange,
  onSend,
  onStop,
  children,
}: Props) {
  return (
    <Sender
      ref={senderRef}
      className="chat-sender"
      aria-label="消息"
      value={value}
      onChange={onChange}
      onSubmit={onSend}
      disabled={disabled}
      readOnly={connecting}
      placeholder="说说你的问题，或一起拆解一个任务…"
      autoSize={{ minRows: 2, maxRows: 8 }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return false
      }}
      suffix={false}
      footer={
        <div className="chat-controls">
          <div className="chat-controls-options">{children}</div>
          {running ? (
            <Button
              className="chat-stop"
              type="text"
              aria-label="停止回复"
              title="停止回复"
              disabled={stopping}
              onClick={onStop}
              icon={stopping ? <LoadingOutlined spin /> : <span className="chat-stop-square" />}
            />
          ) : (
            <Button
              className="chat-send"
              type="primary"
              aria-label="发送消息"
              title="发送消息"
              disabled={disabled || !value.trim() || busy || connecting}
              icon={connecting ? <LoadingOutlined spin /> : <ArrowUpOutlined />}
              onClick={onSend}
            />
          )}
        </div>
      }
    />
  )
}
