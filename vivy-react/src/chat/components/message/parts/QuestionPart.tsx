import { CheckCircleOutlined, ClockCircleOutlined, MinusCircleOutlined, RightOutlined } from '@ant-design/icons'
import type { AgentQuestionPart } from '@/apis/ai/chat'
import TraceLine from './TraceLine'
import './parts.less'

/** 询问等待时只显示状态，回答后可展开查看。 */
export default function QuestionPart({ part }: { part: AgentQuestionPart }) {
  if (part.status === 'waiting' || part.status === 'cancelled') {
    const waiting = part.status === 'waiting'
    return (
      <div className="chat-trace-line" role="status">
        <TraceLine
          icon={waiting ? <ClockCircleOutlined /> : <MinusCircleOutlined />}
          title={waiting ? '询问中' : '询问已取消'}
          shimmer={waiting}
        />
      </div>
    )
  }

  const answers = new Map(part.answers?.map(({ id, content }) => [id, content]))
  return (
    <details className="chat-trace" data-status={part.status}>
      <summary>
        <RightOutlined className="chat-trace-chevron" />
        <TraceLine icon={<CheckCircleOutlined />} title="已回答" />
      </summary>
      <dl className="chat-trace-body chat-question-detail">
        {part.questions.map(({ id, content }, index) => (
          <div key={id}>
            <dt>
              {index + 1}. {content}
            </dt>
            <dd>{answers.get(id)}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
