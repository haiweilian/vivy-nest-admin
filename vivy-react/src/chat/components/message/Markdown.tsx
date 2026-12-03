import { CopyOutlined } from '@ant-design/icons'
import { CodeHighlighter } from '@ant-design/x'
import XMarkdown from '@ant-design/x-markdown'
import type { ComponentProps } from '@ant-design/x-markdown'
import { Button, message, theme, Tooltip } from 'antd'
import { memo } from 'react'
import './markdown.less'

interface MarkdownNode {
  type: string
  data?: string
  children?: MarkdownNode[]
}

function nodeText(node: MarkdownNode): string {
  if (node.type === 'text') return node.data || ''
  return node.children?.map(nodeText).join('') || ''
}

const HighlightedCode = memo(function HighlightedCode({ lang, content }: { lang: string; content: string }) {
  const { token } = theme.useToken()
  return (
    <CodeHighlighter
      className="chat-code"
      lang={lang || 'text'}
      style={{ width: '100%', background: token.colorFillAlter, color: token.colorText }}
      styles={{ code: { padding: 0 } }}
      highlightProps={{
        style: {
          'code[class*="language-"]': { color: token.colorText, background: 'transparent' },
          'pre[class*="language-"]': { color: token.colorText, background: token.colorFillAlter },
          comment: { color: token.colorTextSecondary },
          prolog: { color: token.colorTextSecondary },
          punctuation: { color: token.colorTextSecondary },
          keyword: { color: token.colorPrimary },
          operator: { color: token.colorPrimary },
          string: { color: token.colorSuccess },
          'attr-value': { color: token.colorSuccess },
          number: { color: token.colorWarning },
          boolean: { color: token.colorWarning },
          function: { color: token.colorInfo },
          'class-name': { color: token.colorInfo },
          property: { color: token.colorInfo },
          tag: { color: token.colorPrimary },
        },
        customStyle: {
          padding: 12,
          margin: 0,
          fontSize: 13,
          lineHeight: 1.7,
          borderRadius: 0,
          color: token.colorText,
          background: token.colorFillAlter,
          overflow: 'auto hidden',
        },
      }}
      header={
        <div className="chat-code-header">
          <span>{lang || '文本'}</span>
          <Tooltip title="复制代码">
            <Button
              type="text"
              size="small"
              aria-label="复制代码"
              icon={<CopyOutlined />}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(content)
                  message.success('代码已复制')
                } catch {
                  message.error('复制失败，请手动选择代码')
                }
              }}
            />
          </Tooltip>
        </div>
      }
    >
      {content}
    </CodeHighlighter>
  )
})

function CodeBlock({ domNode }: ComponentProps) {
  const code = 'children' in domNode ? domNode.children.find((node) => 'name' in node && node.name === 'code') : null
  const lang = code && 'attribs' in code ? code.attribs.class?.replace(/^language-/, '') : ''
  const content = nodeText(code || domNode).replace(/\n$/, '')
  return <HighlightedCode lang={lang || ''} content={content} />
}

function TableBlock({ children }: ComponentProps) {
  return (
    <div className="chat-table" role="region" aria-label="数据表格，可横向滚动" tabIndex={0}>
      <table>{children}</table>
    </div>
  )
}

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
  return (
    <XMarkdown
      className={`chat-markdown ${className}`}
      content={content}
      disableDefaultStyles
      openLinksInNewTab
      components={components}
      streaming={{ hasNextChunk: streaming, incremental: true }}
    />
  )
})
