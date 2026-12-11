import { SafetyCertificateOutlined } from '@ant-design/icons'
import { Button, Space } from 'antd'
import type { AgentApprovalPart, ChatApprovalDecision } from '@/apis/ai/chat'
import './composer.less'

interface Props {
  approval: AgentApprovalPart
  busy: boolean
  onSubmit: (decision: ChatApprovalDecision) => void
  onStop: () => void
}

/** 当前工具的审批，选择后直接提交。 */
export default function ComposerApproval({ approval, busy, onSubmit, onStop }: Props) {
  return (
    <section className="chat-composer-interaction" aria-label="工具审批" aria-busy={busy}>
      <div className="chat-interaction-header">
        <span className="chat-interaction-heading">
          <span className="chat-interaction-icon">
            <SafetyCertificateOutlined />
          </span>
          工具审批
        </span>
      </div>

      <p className="chat-approval-content">{approval.content}</p>

      <div className="chat-interaction-actions">
        <Button type="text" size="small" disabled={busy} onClick={onStop}>
          停止回复
        </Button>
        <Space size={8} wrap>
          <Button disabled={busy} onClick={() => onSubmit({ id: approval.id, value: 'rejected' })}>
            拒绝
          </Button>
          <Button type="primary" disabled={busy} onClick={() => onSubmit({ id: approval.id, value: 'approved' })}>
            通过
          </Button>
        </Space>
      </div>
    </section>
  )
}
