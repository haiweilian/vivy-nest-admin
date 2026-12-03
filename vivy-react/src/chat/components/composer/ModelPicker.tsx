import { CheckOutlined, DeploymentUnitOutlined } from '@ant-design/icons'
import { Button, Dropdown, Tooltip } from 'antd'
import type { AgentModel } from '@/apis/ai/chat'

interface Props {
  models: AgentModel[]
  value: string
  disabled?: boolean
  onChange: (id: string) => void
}

/** 模型选择器：列出启用模型，选中态由 value 决定 */
export default function ModelPicker({ models, value, disabled, onChange }: Props) {
  const selected = models.find((item) => item.id === value)

  return (
    <Dropdown
      placement="topLeft"
      classNames={{ root: 'chat-model-popup' }}
      menu={{
        selectedKeys: selected ? [selected.id] : [],
        items: models.map((item) => ({
          key: item.id,
          label: (
            <Button
              className="chat-model-option"
              type="text"
              block
              aria-label={`选用${item.modelName}`}
              onClick={() => onChange(item.id)}
            >
              <span className="chat-model-check">{selected?.id === item.id ? <CheckOutlined /> : null}</span>
              <span>
                <strong>{item.modelName}</strong>
                <small>{item.vendor}</small>
              </span>
            </Button>
          ),
        })),
      }}
      trigger={['click']}
    >
      <Tooltip title={selected?.modelName || '选择模型'}>
        <Button
          className="chat-model-trigger"
          type="text"
          icon={<DeploymentUnitOutlined />}
          aria-label="选择模型"
          disabled={disabled || !models.length}
        />
      </Tooltip>
    </Dropdown>
  )
}
