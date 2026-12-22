import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import type { ActionType, ProColumns } from '@ant-design/pro-components'
import { ProTable } from '@ant-design/pro-components'
import { useRequest } from '@umijs/max'
import { Alert, Button, Card, Col, DatePicker, Form, Input, Row, Select, Space, Statistic, Tooltip } from 'antd'
import type { Dayjs } from 'dayjs'
import dayjs from 'dayjs'
import type { ReactNode } from 'react'
import { useMemo, useRef, useState } from 'react'
import {
  getChatStatisticsOverview,
  listChatStatisticsModel,
  listChatStatisticsSession,
} from '@/apis/ai/chat-statistics'
import type { ChatStatisticsQueryParams, ChatStatisticsSession } from '@/apis/ai/chat-statistics'
import { formatDateTime } from '@/utils/date'

interface FilterFormValues {
  /** 统计日期范围（按自然日，包含结束日期） */
  range: [Dayjs, Dayjs]

  /** 用户账号、昵称或用户ID */
  user?: string

  /** 模型ID */
  modelId?: string

  /** 会话标题或会话ID */
  search?: string
}

/** 默认统计范围：近7天 */
function defaultFilterValues(): FilterFormValues {
  return {
    range: [dayjs().subtract(6, 'day').startOf('day'), dayjs().startOf('day')],
    user: '',
    modelId: undefined,
    search: '',
  }
}

/** 将表单筛选转换为接口参数 */
function toQuery(values: FilterFormValues): ChatStatisticsQueryParams {
  const [start, end] = values.range
  const query: ChatStatisticsQueryParams = {
    startTime: formatDateTime(start.startOf('day').toDate()),
    endTime: formatDateTime(end.add(1, 'day').startOf('day').toDate()),
  }
  const user = values.user?.trim()
  if (user) query.user = user
  if (values.modelId) query.modelId = values.modelId
  const search = values.search?.trim()
  if (search) query.search = search
  return query
}

function formatNumber(value: number | null | undefined) {
  return value == null ? '-' : value.toLocaleString('zh-CN')
}

function formatTokens(value: number | null | undefined) {
  if (value == null) return '-'
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(2)}亿`
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)}万`
  return value.toLocaleString('zh-CN')
}

function formatRate(rate: number | null | undefined) {
  return rate == null ? '-' : `${(rate * 100).toFixed(1)}%`
}

function formatDuration(ms: number | null | undefined) {
  if (ms == null) return '-'
  if (ms < 1000) return `${ms} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

const ChatStatisticsPage = () => {
  const [form] = Form.useForm<FilterFormValues>()
  const actionRef = useRef<ActionType>(null)
  const [initialValues] = useState<FilterFormValues>(() => defaultFilterValues())
  const [filters, setFilters] = useState<ChatStatisticsQueryParams>(() => toQuery(initialValues))
  const [refreshKey, setRefreshKey] = useState(0)

  // 概览数据
  const {
    data: overview,
    loading: overviewLoading,
    error: overviewError,
    refresh: reloadOverview,
  } = useRequest(() => getChatStatisticsOverview(filters), {
    refreshDeps: [filters],
  })

  // 模型筛选选项
  const { data: modelData, loading: modelLoading } = useRequest(listChatStatisticsModel)
  const modelOptions = useMemo(
    () =>
      (modelData ?? []).map((model) => ({
        value: model.id,
        label: `${model.modelName}（${model.vendor}）`,
      })),
    [modelData]
  )

  // 日期预设
  const datePresets = useMemo(
    () => [
      { label: '今日', value: [dayjs().startOf('day'), dayjs().startOf('day')] as [Dayjs, Dayjs] },
      {
        label: '近7天',
        value: [dayjs().subtract(6, 'day').startOf('day'), dayjs().startOf('day')] as [Dayjs, Dayjs],
      },
      {
        label: '近30天',
        value: [dayjs().subtract(29, 'day').startOf('day'), dayjs().startOf('day')] as [Dayjs, Dayjs],
      },
    ],
    []
  )

  // 核心指标
  const metrics = useMemo<{ title: string; value: string; tooltip?: ReactNode }[]>(() => {
    const data = overviewError ? undefined : overview
    const modelTokens = data?.modelTokens ?? []
    const tokenTooltip = modelTokens.length ? (
      <div>
        {modelTokens.map((model) => (
          <div key={model.modelId || model.modelName}>
            {model.modelName}：输入 {formatNumber(model.inputTokens)} / 输出 {formatNumber(model.outputTokens)}（共{' '}
            {formatNumber(model.totalTokens)}）
          </div>
        ))}
      </div>
    ) : undefined
    return [
      { title: '总会话数', value: formatNumber(data?.sessionCount) },
      { title: 'Token 消耗', value: formatTokens(data?.totalTokens), tooltip: tokenTooltip },
      { title: '成功比率', value: formatRate(data?.successRate) },
      { title: '平均耗时', value: formatDuration(data?.avgDurationMs) },
    ]
  }, [overview, overviewError])

  /** 查询 */
  const handleSearch = async () => {
    const values = await form.validateFields()
    setFilters(toQuery(values))
    setRefreshKey((key) => key + 1)
  }

  /** 重置筛选 */
  const handleReset = () => {
    const values = defaultFilterValues()
    form.setFieldsValue(values)
    setFilters(toQuery(values))
    setRefreshKey((key) => key + 1)
  }

  const columns: ProColumns<ChatStatisticsSession>[] = [
    {
      title: '用户',
      dataIndex: 'userId',
      search: false,
      width: 150,
    },
    {
      title: '会话',
      dataIndex: 'title',
      search: false,
      width: 220,
      ellipsis: true,
      render: (_, record) => (
        <Tooltip title={`会话ID：${record.sessionId}`}>
          <span>{record.title}</span>
        </Tooltip>
      ),
    },
    {
      title: '模型',
      dataIndex: 'models',
      search: false,
      width: 200,
      ellipsis: true,
      render: (_, record) => (record.models.length ? record.models.map((model) => model.name).join('、') : '-'),
    },
    {
      title: 'Token 消耗',
      dataIndex: 'totalTokens',
      search: false,
      width: 130,
      render: (_, record) => (
        <Tooltip
          title={
            <div>
              <div>
                输入 {formatNumber(record.inputTokens)} / 输出 {formatNumber(record.outputTokens)}
              </div>
              {record.models.map((model) => (
                <div key={model.id || model.name}>
                  {model.name}：输入 {formatNumber(model.inputTokens)} / 输出 {formatNumber(model.outputTokens)}（
                  {formatTokens(model.totalTokens)}）
                </div>
              ))}
            </div>
          }
        >
          <span>{formatTokens(record.totalTokens)}</span>
        </Tooltip>
      ),
    },
    {
      title: '成功比率',
      dataIndex: 'successRate',
      search: false,
      width: 100,
      render: (_, record) => formatRate(record.successRate),
    },
    {
      title: '平均耗时',
      dataIndex: 'avgDurationMs',
      search: false,
      width: 110,
      render: (_, record) => formatDuration(record.avgDurationMs),
    },
    {
      title: '最近活跃',
      dataIndex: 'lastActiveAt',
      search: false,
      width: 170,
      render: (_, record) => record.lastActiveAt ?? '-',
    },
  ]

  return (
    <>
      <Card size="small">
        <Form form={form} layout="horizontal" initialValues={initialValues} onFinish={handleSearch}>
          <Row gutter={[16, 0]}>
            <Col xs={24} md={8}>
              <Form.Item
                name="range"
                label="时间范围"
                labelCol={{ flex: '80px' }}
                wrapperCol={{ flex: 1 }}
                style={{ width: '100%', marginBottom: 8 }}
                rules={[{ required: true, message: '请选择时间范围' }]}
              >
                <DatePicker.RangePicker
                  allowClear={false}
                  presets={datePresets}
                  style={{ width: '100%' }}
                  disabledDate={(current) => current && current > dayjs().endOf('day')}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="modelId"
                label="模型"
                labelCol={{ flex: '80px' }}
                wrapperCol={{ flex: 1 }}
                style={{ width: '100%', marginBottom: 8 }}
              >
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="全部模型"
                  style={{ width: '100%' }}
                  loading={modelLoading}
                  options={modelOptions}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={[16, 0]}>
            <Col xs={24} md={8}>
              <Form.Item
                name="user"
                label="用户"
                labelCol={{ flex: '80px' }}
                wrapperCol={{ flex: 1 }}
                style={{ width: '100%', marginBottom: 0 }}
              >
                <Input allowClear placeholder="用户账号、昵称或ID" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="search"
                label="会话"
                labelCol={{ flex: '80px' }}
                wrapperCol={{ flex: 1 }}
                style={{ width: '100%', marginBottom: 0 }}
              >
                <Input allowClear placeholder="会话标题或ID" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item wrapperCol={{ flex: 1 }} style={{ width: '100%', marginBottom: 0 }}>
                <Space>
                  <Button type="primary" htmlType="submit" icon={<SearchOutlined />} loading={overviewLoading}>
                    查询
                  </Button>
                  <Button icon={<ReloadOutlined />} onClick={handleReset}>
                    重置
                  </Button>
                </Space>
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Card>

      {overviewError ? (
        <Alert
          style={{ marginTop: 16 }}
          type="error"
          showIcon
          message="统计概览加载失败"
          action={
            <Button size="small" onClick={() => reloadOverview()}>
              重试
            </Button>
          }
        />
      ) : null}

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        {metrics.map((metric) => (
          <Col key={metric.title} xs={24} sm={12} xl={{ flex: '1 1 0' }}>
            <Card size="small" loading={overviewLoading}>
              {metric.tooltip ? (
                <Tooltip title={metric.tooltip}>
                  <Statistic title={metric.title} value={metric.value} />
                </Tooltip>
              ) : (
                <Statistic title={metric.title} value={metric.value} />
              )}
            </Card>
          </Col>
        ))}
      </Row>

      <ProTable<ChatStatisticsSession>
        rowKey="sessionId"
        headerTitle="统计列表"
        bordered
        search={false}
        actionRef={actionRef}
        columns={columns}
        params={{ ...filters, refreshKey }}
        scroll={{ x: 1060 }}
        style={{ marginTop: 16 }}
        pagination={{
          defaultPageSize: 10,
          showSizeChanger: true,
          showTotal: (total) => `共 ${total} 条`,
        }}
        request={async (params) => {
          const { items, meta } = await listChatStatisticsSession({
            ...filters,
            page: params.current,
            limit: params.pageSize,
          })
          return { data: items, total: meta.totalItems }
        }}
      />
    </>
  )
}

export default ChatStatisticsPage
