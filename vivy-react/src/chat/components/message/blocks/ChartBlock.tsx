import { lazy, Suspense } from 'react'

const Chart = lazy(() => import('./Chart'))

const loading = (
  <div className="chat-chart-note" role="status">
    正在生成图表…
  </div>
)

/** 图表代码块闭合后即可加载绘图组件。 */
export default function ChartBlock({
  content,
  streaming,
  incomplete,
}: {
  content: string
  streaming: boolean
  incomplete: boolean
}) {
  if (incomplete) return streaming ? loading : <div className="chat-chart-note">图表内容不完整</div>

  return (
    <Suspense fallback={loading}>
      <Chart content={content} />
    </Suspense>
  )
}
