import { renderToReactElement } from '@tiptap/static-renderer/pm/react'
import { useMemo } from 'react'
import { markdownExtensions, markdownManager } from './markdown'
import { useMarkdownTheme } from './theme'
import './content.scss'

const options: NonNullable<Parameters<typeof renderToReactElement>[0]['options']> = {
  nodeMapping: {
    taskItem: ({ node, children }) => (
      <li data-type="taskItem" data-checked={node.attrs.checked}>
        <label>
          <input type="checkbox" checked={node.attrs.checked} disabled aria-label="任务状态" />
          <span aria-hidden="true" />
        </label>
        <div>{children}</div>
      </li>
    ),
  },
}

export default function MarkdownViewer({ content }: { content: string }) {
  const themeStyle = useMarkdownTheme()
  const rendered = useMemo(
    () =>
      renderToReactElement({
        content: markdownManager.parse(content),
        extensions: markdownExtensions,
        options,
      }),
    [content]
  )

  return (
    <div className="markdown-content tiptap ProseMirror readonly" style={themeStyle}>
      {rendered}
    </div>
  )
}
