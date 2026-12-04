import type { ReactNode } from 'react'
import type { AgentRunStatus } from '@/apis/ai/chat'

/** 过程行的摘要内容：状态图标、标题、附加信息与工具路径。 */
export default function TraceLine({
  icon,
  title,
  meta,
  detail,
  shimmer,
}: {
  icon: ReactNode
  title: ReactNode
  meta?: ReactNode
  detail?: string
  shimmer?: boolean
}) {
  return (
    <>
      <span className="chat-trace-icon">{icon}</span>
      <span className="chat-trace-title" data-shimmer={shimmer || undefined}>
        {title}
      </span>
      {meta ? <span className="chat-trace-meta">{meta}</span> : null}
      {detail ? (
        <span className="chat-trace-path" title={detail}>
          {detail}
        </span>
      ) : null}
    </>
  )
}

/** 中断状态的提示，运行中和成功不额外标注。 */
export function stopText(status: AgentRunStatus) {
  if (status === 'failed') return '已中断'
  if (status === 'cancelled') return '已停止'
  return undefined
}
