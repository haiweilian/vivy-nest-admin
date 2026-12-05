import {
  Area,
  Bar,
  Column,
  Funnel,
  Heatmap,
  Histogram,
  Line,
  Pie,
  Radar,
  Rose,
  Scatter,
  Waterfall,
} from '@ant-design/charts'
import { useModel } from '@umijs/max'
import { memo } from 'react'
import type { ComponentType } from 'react'
import * as z from 'zod'

const field = z.string().min(1).max(80)
const chartSchema = z.object({
  type: z.enum([
    'column',
    'bar',
    'line',
    'area',
    'radar',
    'rose',
    'funnel',
    'waterfall',
    'scatter',
    'bubble',
    'pie',
    'donut',
    'heatmap',
    'histogram',
  ]),
  title: z.string().trim().min(1).max(120),
  data: z
    .array(z.record(field, z.union([z.string().max(160), z.number(), z.null()])))
    .min(1)
    .max(500),
  encoding: z.object({
    x: field.optional(),
    y: field.optional(),
    series: field.optional(),
    category: field.optional(),
    value: field.optional(),
    size: field.optional(),
  }),
})

const category = z.union([z.string().trim().min(1), z.number()]).transform(String)
const measure = z.number()
const nonNegative = measure.min(0)

/** 按图表类型校验映射，并将模型的字段名转换为绘图组件使用的固定字段。 */
function parseChart(content: string) {
  if (content.length > 100_000) return

  let input: unknown
  try {
    input = JSON.parse(content)
  } catch {
    return
  }

  const parsed = chartSchema.safeParse(input)
  if (!parsed.success) return

  const { type, title, data, encoding } = parsed.data
  const trend = type === 'line' || type === 'area'
  const scatter = type === 'scatter' || type === 'bubble'
  const pie = type === 'pie' || type === 'donut'
  const heatmap = type === 'heatmap'
  const histogram = type === 'histogram'
  const rowSchema = z.object({
    x: scatter || histogram ? measure : category,
    y:
      pie || histogram
        ? z.undefined()
        : heatmap
          ? category
          : trend
            ? measure.nullable()
            : type === 'funnel'
              ? nonNegative
              : measure,
    series: category.optional(),
    value: pie ? nonNegative : heatmap ? measure : z.undefined(),
    size: type === 'bubble' ? nonNegative : z.undefined(),
  })

  const rows = []
  for (const row of data) {
    const get = (key?: string) => (key && Object.hasOwn(row, key) ? row[key] : undefined)
    const result = rowSchema.safeParse({
      x: get(pie ? encoding.category : encoding.x),
      y: pie || histogram ? undefined : get(encoding.y),
      series: get(encoding.series),
      value: pie || heatmap ? get(encoding.value) : undefined,
      size: type === 'bubble' ? get(encoding.size) : undefined,
    })
    if (!result.success || (encoding.series && result.data.series === undefined)) return
    rows.push(result.data)
  }

  if (trend && rows.every((row) => row.y === null)) return
  if (pie && rows.every((row) => row.value === 0)) return

  return { type, title, data: rows, grouped: encoding.series !== undefined }
}

/** Ant Design Charts 使用 React 渲染提示框，回复里的标签按文本展示。 */
function renderTooltip(
  _event: unknown,
  { title, items }: { title?: string; items: { name?: string; value?: string | number; color?: string }[] }
) {
  return (
    <div className="chat-chart-tooltip">
      {title && <strong>{title}</strong>}
      {items.map(({ name, value, color }) => (
        <div key={JSON.stringify([name, value, color])}>{`${name ? `${name} ` : ''}${value ?? ''}`}</div>
      ))}
    </div>
  )
}

interface AxisChartProps {
  data: NonNullable<ReturnType<typeof parseChart>>['data']
  autoFit: boolean
  height: number
  theme: string
  interaction: { tooltip: { render: typeof renderTooltip } }
  xField: string
  yField: string
  colorField?: string
  group?: boolean
}

const axisCharts: Record<
  'column' | 'bar' | 'line' | 'area' | 'radar' | 'rose' | 'funnel' | 'waterfall',
  ComponentType<AxisChartProps>
> = { column: Column, bar: Bar, line: Line, area: Area, radar: Radar, rose: Rose, funnel: Funnel, waterfall: Waterfall }

function renderChart({ type, data, grouped }: NonNullable<ReturnType<typeof parseChart>>, dark?: boolean) {
  const config = {
    data,
    autoFit: true,
    height: 260,
    theme: dark ? 'classicDark' : 'classic',
    interaction: { tooltip: { render: renderTooltip } },
  }
  if (type === 'pie' || type === 'donut') {
    return <Pie {...config} angleField="value" colorField="x" innerRadius={type === 'donut' ? 0.62 : 0} />
  }
  if (type === 'heatmap') return <Heatmap {...config} mark="cell" xField="x" yField="y" colorField="value" />
  if (type === 'histogram') return <Histogram {...config} binField="x" />

  const axes = { xField: 'x', yField: 'y', colorField: grouped ? 'series' : undefined }
  if (type === 'scatter' || type === 'bubble') {
    return <Scatter {...config} {...axes} sizeField={type === 'bubble' ? 'size' : undefined} />
  }

  const Plot = axisCharts[type]
  return <Plot {...config} {...axes} group={grouped && (type === 'column' || type === 'bar')} />
}

/** 在最终回复中绘制经过校验的图表数据。 */
export default memo(function Chart({ content }: { content: string }) {
  const { initialState } = useModel('@@initialState')
  const chart = parseChart(content)
  if (!chart) return <div className="chat-chart-note">图表数据为空或格式不正确</div>

  return (
    <figure className="chat-chart" aria-label={chart.title}>
      <figcaption>{chart.title}</figcaption>
      {renderChart(chart, initialState?.isDarkMode)}
    </figure>
  )
})
