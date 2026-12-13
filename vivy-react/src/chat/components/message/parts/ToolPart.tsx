import {
  ExclamationCircleOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  LoadingOutlined,
  RightOutlined,
  ToolOutlined,
} from '@ant-design/icons'
import type { ReactNode } from 'react'
import type { AgentToolPart } from '@/apis/ai/chat'
import Markdown from '../Markdown'
import TraceLine, { stopText } from './TraceLine'

function ToolOutput({ text }: { text: string }) {
  return <pre className="chat-tool-output">{text}</pre>
}

function defaultRender(part: AgentToolPart) {
  return part.output ? <ToolOutput text={part.output} /> : null
}

function writeFileRender(part: AgentToolPart) {
  return (
    <>
      {typeof part.input?.content === 'string' ? (
        <details className="chat-file-preview">
          <summary>文件内容</summary>
          <Markdown content={part.input.content} />
        </details>
      ) : null}
      {part.output ? <ToolOutput text={part.output} /> : null}
    </>
  )
}

/** 单个工具的结果展示规则。 */
interface ToolDescriptor {
  /** 结果区内容，缺省按 output 或 detail 输出纯文本。 */
  render?: (part: AgentToolPart) => ReactNode
  /** 参数区需要隐藏的字段，通常是与结果区重复的长文本。 */
  hideInput?: string[]
}

/** 按工具名称登记展示规则，新增工具只需在这里补一项。 */
const toolDescriptors: Record<string, ToolDescriptor> = {
  write_file: { render: writeFileRender, hideInput: ['content'] },
  read_file: { render: defaultRender },
  edit_file: { render: defaultRender },
}

/** 运行中和失败时显示状态图标，其余按工具名称选择图标。 */
function toolIcon(part: AgentToolPart) {
  if (part.status === 'running') return <LoadingOutlined spin />
  if (part.status === 'failed') return <ExclamationCircleOutlined />
  if (part.name === 'search_knowledge') return <FileSearchOutlined />
  return part.name.includes('file') ? <FileTextOutlined /> : <ToolOutlined />
}

/** 去掉与结果区重复的参数，避免同一份长文本展示两次。 */
function toolInput(part: AgentToolPart) {
  const hidden = toolDescriptors[part.name]?.hideInput
  if (!part.input || !hidden?.length) return part.input
  return Object.fromEntries(Object.entries(part.input).filter(([key]) => !hidden.includes(key)))
}

/** 渲染工具结果，未登记的工具回退为纯文本。 */
function renderToolResult(part: AgentToolPart) {
  const descriptor = toolDescriptors[part.name]
  if (descriptor?.render) return descriptor.render(part)
  const text = part.output || part.detail
  return text ? <ToolOutput text={text} /> : null
}

/** 工具调用：摘要行显示名称与路径，展开后可查看参数、结果与结构化数据。 */
export default function ToolPart({ part }: { part: AgentToolPart }) {
  const icon = toolIcon(part)
  const input = toolInput(part)

  return (
    <details className="chat-trace" data-status={part.status}>
      <summary>
        <RightOutlined className="chat-trace-chevron" />
        <TraceLine
          icon={icon}
          title={part.label}
          meta={stopText(part.status)}
          detail={part.detail}
          shimmer={part.status === 'running'}
        />
      </summary>
      <div className="chat-trace-body">
        {input && Object.keys(input).length ? (
          <details className="chat-tool-data">
            <summary>参数</summary>
            <pre>{JSON.stringify(input, null, 2)}</pre>
          </details>
        ) : null}
        {renderToolResult(part)}
        {part.artifact !== undefined ? (
          <details className="chat-tool-data">
            <summary>结构化结果</summary>
            <pre>{JSON.stringify(part.artifact, null, 2)}</pre>
          </details>
        ) : null}
      </div>
    </details>
  )
}
