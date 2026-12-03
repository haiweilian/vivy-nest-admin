import { BulbOutlined, ExclamationCircleOutlined, LoadingOutlined, RightOutlined } from '@ant-design/icons'
import type { AgentReasoningPart } from '@/apis/ai/chat'
import { parseDateTime } from '@/utils/date'
import Markdown from '../Markdown'
import TraceLine, { stopText } from './TraceLine'

/** 思考耗时，秒级保留一位小数。 */
function elapsedText(part: AgentReasoningPart) {
  if (!part.finishedAt) return undefined
  const seconds = (parseDateTime(part.finishedAt).getTime() - parseDateTime(part.startedAt).getTime()) / 1000
  return Number.isFinite(seconds) ? `${Math.max(0, seconds).toFixed(1)} 秒` : undefined
}

/** 思考过程：未产生内容时只占一行状态，有内容后折叠为可展开详情。 */
export default function ReasoningPart({ part }: { part: AgentReasoningPart }) {
  const running = part.status === 'running'
  const hasText = Boolean(part.text.trim())
  if (!hasText && !running) return null

  const icon = running ? (
    <LoadingOutlined spin />
  ) : part.status === 'failed' ? (
    <ExclamationCircleOutlined />
  ) : (
    <BulbOutlined />
  )

  const line = (
    <TraceLine icon={icon} title={running ? '思考中…' : '思考过程'} meta={stopText(part.status) ?? elapsedText(part)} />
  )

  if (!hasText) {
    return (
      <div className="chat-trace-line" role="status">
        {line}
      </div>
    )
  }

  return (
    <details className="chat-trace" data-status={part.status}>
      <summary>
        <RightOutlined className="chat-trace-chevron" />
        {line}
      </summary>
      <div className="chat-trace-body">
        <Markdown className="chat-reasoning" content={part.text} streaming={running} />
      </div>
    </details>
  )
}
