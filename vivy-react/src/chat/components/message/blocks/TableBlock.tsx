import type { ComponentProps } from '@ant-design/x-markdown'

export default function TableBlock({ children }: ComponentProps) {
  return (
    <div className="chat-table" role="region" aria-label="数据表格，可横向滚动" tabIndex={0}>
      <table>{children}</table>
    </div>
  )
}
