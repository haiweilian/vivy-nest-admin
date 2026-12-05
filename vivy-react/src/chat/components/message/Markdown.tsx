import XMarkdown from '@ant-design/x-markdown'
import { memo, useMemo } from 'react'
import CodeBlock from './blocks/CodeBlock'
import TableBlock from './blocks/TableBlock'
import './blocks/blocks.less'
import './markdown.less'

const components = { pre: CodeBlock, table: TableBlock }

/** 正文、思考与文件预览共用排版；关闭默认标签样式，避免字号和间距相互覆盖 */
export default memo(function Markdown({
  content,
  streaming = false,
  className = '',
}: {
  content: string
  streaming?: boolean
  className?: string
}) {
  const componentsProps = useMemo(() => ({ pre: { streaming } }), [streaming])

  return (
    <XMarkdown
      className={`chat-markdown ${className}`}
      content={content}
      disableDefaultStyles
      openLinksInNewTab
      components={components}
      componentsProps={componentsProps}
      streaming={{ hasNextChunk: streaming, incremental: true }}
    />
  )
})
