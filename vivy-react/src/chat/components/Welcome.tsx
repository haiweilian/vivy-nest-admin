import { RobotOutlined } from '@ant-design/icons'
import './welcome.less'

export default function Welcome({ disabled, onSelect }: { disabled: boolean; onSelect: (text: string) => void }) {
  return (
    <div className="chat-welcome">
      <div className="chat-welcome-icon">
        <RobotOutlined style={{ fontSize: 22 }} />
      </div>
      <h3>从一个问题开始</h3>
      <p>一起分析问题、拆解任务、整理内容。</p>
    </div>
  )
}
