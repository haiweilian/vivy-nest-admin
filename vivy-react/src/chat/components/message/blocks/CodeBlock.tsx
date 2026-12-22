import { CopyOutlined } from '@ant-design/icons'
import { CodeHighlighter } from '@ant-design/x'
import type { ComponentProps } from '@ant-design/x-markdown'
import { Button, theme, Tooltip } from 'antd'
import { memo } from 'react'
import { Message } from '@/components/App'
import ChartBlock from './ChartBlock'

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
                  Message.success('代码已复制')
                } catch {
                  Message.error('复制失败，请手动选择代码')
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

export default function CodeBlock({ domNode, streaming }: ComponentProps) {
  const code = 'children' in domNode ? domNode.children.find((node) => 'name' in node && node.name === 'code') : null
  const attrs = code && 'attribs' in code ? code.attribs : undefined
  const lang = attrs?.class?.replace(/^language-/, '')
  const content = nodeText(code || domNode)

  if (lang === 'chart') {
    return (
      <ChartBlock content={content} streaming={streaming === true} incomplete={attrs?.['data-state'] === 'loading'} />
    )
  }

  return <HighlightedCode lang={lang || ''} content={content.replace(/\n$/, '')} />
}
