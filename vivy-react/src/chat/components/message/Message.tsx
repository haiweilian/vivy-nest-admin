import { memo } from 'react'
import type { AgentMessage, AgentPart } from '@/apis/ai/chat'
import Execution from './Execution'
import Markdown from './Markdown'
import ApprovalPart from './parts/ApprovalPart'
import QuestionPart from './parts/QuestionPart'
import './message.less'

function isStandalonePart(part: AgentPart) {
  return part.type === 'text' || ((part.type === 'approval' || part.type === 'question') && part.status === 'waiting')
}

/** 正文与连续执行记录按原始顺序分段，用户输入保留纯文本 */
export default memo(function Message({ message }: { message: AgentMessage }) {
  if (message.role === 'user')
    return (
      <div className="chat-user-text">
        {message.parts
          .filter((part) => part.type === 'text')
          .map((part) => part.text)
          .join('\n')}
      </div>
    )

  // 合并相邻执行步骤，正文和等待中的交互单独成段。
  const sections: { id: string; parts: AgentPart[] }[] = []
  for (const part of message.parts) {
    const previous = sections[sections.length - 1]

    if (!isStandalonePart(part) && previous && !isStandalonePart(previous.parts[0])) {
      previous.parts.push(part)
    } else {
      sections.push({ id: part.id, parts: [part] })
    }
  }

  return (
    <div className="chat-parts">
      {sections.map(({ id, parts }) => {
        const first = parts[0]

        if (first.type === 'approval' && first.status === 'waiting') {
          return <ApprovalPart key={id} part={first} />
        }

        if (first.type === 'question' && first.status === 'waiting') {
          return <QuestionPart key={id} part={first} />
        }

        if (first.type === 'text') {
          return first.text ? (
            <Markdown key={id} content={first.text} streaming={message.status === 'streaming'} />
          ) : null
        }

        return <Execution key={id} parts={parts} running={message.status === 'streaming'} />
      })}
    </div>
  )
})
