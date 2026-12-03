import { CheckOutlined, LoadingOutlined, RightOutlined, UnorderedListOutlined } from '@ant-design/icons'
import type { AgentTodosPart } from '@/apis/ai/chat'
import TraceLine from './TraceLine'

/** 任务规划：摘要行显示完成进度，展开后按状态逐条列出。 */
export default function PlanPart({ part, running }: { part: AgentTodosPart; running: boolean }) {
  if (!part.items.length) return null

  const completed = part.items.filter((todo) => todo.status === 'completed').length
  const working = running && part.items.some((todo) => todo.status === 'in_progress')

  return (
    <details className="chat-trace chat-plan">
      <summary>
        <RightOutlined className="chat-trace-chevron" />
        <TraceLine
          icon={working ? <LoadingOutlined spin /> : <UnorderedListOutlined />}
          title="任务规划"
          meta={`${completed} / ${part.items.length}`}
        />
      </summary>
      <ol className="chat-plan-items">
        {part.items.map((todo) => (
          <li key={todo.content} data-completed={todo.status === 'completed'}>
            {todo.status === 'completed' ? (
              <CheckOutlined />
            ) : working && todo.status === 'in_progress' ? (
              <LoadingOutlined spin />
            ) : (
              <span className="chat-plan-dot" />
            )}
            <span>{todo.content}</span>
          </li>
        ))}
      </ol>
    </details>
  )
}
