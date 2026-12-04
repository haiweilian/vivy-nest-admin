import { RightOutlined } from '@ant-design/icons'
import { useState } from 'react'
import type { AgentPart, AgentTodosPart } from '@/apis/ai/chat'
import ApprovalPart from './parts/ApprovalPart'
import PlanPart from './parts/PlanPart'
import QuestionPart from './parts/QuestionPart'
import ReasoningPart from './parts/ReasoningPart'
import ToolPart from './parts/ToolPart'
import './execution.less'
import './parts/parts.less'

/** 连续执行记录收纳成一个区块，正文仍按原始位置呈现 */
export default function Execution({ parts, running }: { parts: AgentPart[]; running: boolean }) {
  const [open, setOpen] = useState(running)

  const plan = parts.find((part): part is AgentTodosPart => part.type === 'todos' && part.items.length > 0)
  const planCompleted = plan ? plan.items.filter((item) => item.status === 'completed').length : 0

  const reasoning = parts.some((part) => part.type === 'reasoning' && (part.text.trim() || part.status === 'running'))

  const toolsCount = parts.filter((part) => part.type === 'tool' && part.name !== 'write_todos').length
  const interactionCount = parts.filter((part) => part.type === 'approval' || part.type === 'question').length

  if (!plan && !toolsCount && !interactionCount && !reasoning) return null

  const executing =
    running &&
    parts.some((part) => {
      return (part.type === 'reasoning' || part.type === 'tool') && part.status === 'running'
    })

  const summary = [
    toolsCount ? `${toolsCount} 次工具调用` : '',
    interactionCount ? `${interactionCount} 次交互` : '',
    plan ? ` · ${planCompleted}/${plan.items.length} 项完成` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <details className="chat-execution" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <RightOutlined className="chat-trace-chevron" />
        <span>{executing ? '正在执行' : '执行过程'}</span>
        <span className="chat-execution-meta">{summary || '思考与规划'}</span>
      </summary>
      <div className="chat-execution-items">
        {parts.map((part) => {
          if (part.type === 'todos') {
            return <PlanPart key={part.id} part={part} running={running} />
          }

          // 规划已有独立列表时省略正常的 write_todos 工具行，失败工具仍保留错误详情。
          if (
            part.type === 'tool' &&
            part.name === 'write_todos' &&
            plan &&
            ['running', 'completed'].includes(part.status)
          ) {
            return null
          }

          if (part.type === 'tool') {
            return <ToolPart key={part.id} part={part} />
          }

          if (part.type === 'reasoning') {
            return <ReasoningPart key={part.id} part={part} />
          }

          if (part.type === 'approval') {
            return <ApprovalPart key={part.id} part={part} />
          }

          if (part.type === 'question') {
            return <QuestionPart key={part.id} part={part} />
          }

          return null
        })}
      </div>
    </details>
  )
}
