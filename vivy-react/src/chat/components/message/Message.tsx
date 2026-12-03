import { memo } from 'react'
import type { AgentMessage, AgentPart } from '@/apis/ai/chat'
import Execution from './Execution'
import Markdown from './Markdown'
import './message.less'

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

  // 只合并相邻的非正文内容；正文出现时立即分段，保留思考、工具与回复的原始顺序。
  const sections: { id: string; parts: AgentPart[] }[] = []
  for (const part of message.parts) {
    const previous = sections[sections.length - 1]
    if (part.type !== 'text' && previous && previous.parts[0].type !== 'text') {
      previous.parts.push(part)
    } else {
      sections.push({ id: part.id, parts: [part] })
    }
  }

  return (
    <div className="chat-parts">
      {sections.map(({ id, parts }) => {
        const first = parts[0]
        return first.type === 'text' ? (
          first.text ? (
            <Markdown key={id} content={first.text} streaming={message.status === 'streaming'} />
          ) : null
        ) : (
          <Execution key={id} parts={parts} running={message.status === 'streaming'} />
        )
      })}
    </div>
  )
})
