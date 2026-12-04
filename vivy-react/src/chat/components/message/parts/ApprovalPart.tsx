import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  MinusCircleOutlined,
  RightOutlined,
} from '@ant-design/icons'
import type { AgentApprovalPart } from '@/apis/ai/chat'
import TraceLine from './TraceLine'
import './parts.less'

const statuses = {
  waiting: { title: '等待审批', icon: <ClockCircleOutlined /> },
  approved: { title: '已通过', icon: <CheckCircleOutlined /> },
  rejected: { title: '已拒绝', icon: <CloseCircleOutlined /> },
  cancelled: { title: '审批已取消', icon: <MinusCircleOutlined /> },
}

/** 审批摘要显示状态，展开后显示审批说明。 */
export default function ApprovalPart({ part }: { part: AgentApprovalPart }) {
  const { status } = part
  const { title, icon } = statuses[status]

  return (
    <details className="chat-trace" data-status={status}>
      <summary>
        <RightOutlined className="chat-trace-chevron" />
        <TraceLine icon={icon} title={title} shimmer={status === 'waiting'} />
      </summary>
      <div className="chat-trace-body chat-approval-detail">{part.content}</div>
    </details>
  )
}
