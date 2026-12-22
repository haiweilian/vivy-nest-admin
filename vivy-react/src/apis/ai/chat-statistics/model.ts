/**
 * 智能体统计筛选条件
 */
export interface ChatStatisticsQueryParams {
  /** 开始时间（YYYY-MM-DD HH:mm:ss，含） */
  startTime?: string

  /** 结束时间（YYYY-MM-DD HH:mm:ss，不含） */
  endTime?: string

  /** 模型ID */
  modelId?: string

  /** 用户账号、昵称或用户ID */
  user?: string

  /** 会话标题或会话ID */
  search?: string
}

/**
 * 智能体统计概览
 */
export interface ChatStatisticsOverview {
  /** 总会话数 */
  sessionCount: number

  /** 成功轮次 */
  completedRuns: number

  /** 失败轮次 */
  failedRuns: number

  /** 取消轮次 */
  cancelledRuns: number

  /** 成功率（0-1），无已结束轮次时为 null */
  successRate: number | null

  /** 输入 Token */
  inputTokens: number

  /** 输出 Token */
  outputTokens: number

  /** 总 Token */
  totalTokens: number

  /** 按模型汇总的 Token 消耗 */
  modelTokens: ChatStatisticsModelUsage[]

  /** 平均响应耗时（毫秒），无成功轮次时为 null */
  avgDurationMs: number | null
}

/**
 * 按模型汇总的 Token 消耗
 */
export interface ChatStatisticsModelUsage {
  /** 模型ID */
  modelId: string

  /** 模型名称 */
  modelName: string

  /** 输入 Token */
  inputTokens: number

  /** 输出 Token */
  outputTokens: number

  /** 总 Token */
  totalTokens: number
}

/**
 * 会话统计中的模型信息
 */
export interface ChatStatisticsSessionModel {
  /** 模型ID */
  id: string

  /** 模型名称 */
  name: string

  /** 输入 Token */
  inputTokens: number

  /** 输出 Token */
  outputTokens: number

  /** 总 Token */
  totalTokens: number
}

/**
 * 会话统计列表项
 */
export interface ChatStatisticsSession {
  /** 会话ID */
  sessionId: string

  /** 会话标题 */
  title: string

  /** 系统用户ID */
  userId: string

  /** 本轮统计涉及的模型 */
  models: ChatStatisticsSessionModel[]

  /** 成功轮次 */
  completedRuns: number

  /** 失败轮次 */
  failedRuns: number

  /** 取消轮次 */
  cancelledRuns: number

  /** 输入 Token */
  inputTokens: number

  /** 输出 Token */
  outputTokens: number

  /** 总 Token */
  totalTokens: number

  /** 成功率（0-1），无已结束轮次时为 null */
  successRate: number | null

  /** 平均响应耗时（毫秒），无成功轮次时为 null */
  avgDurationMs: number | null

  /** 最近活跃时间 */
  lastActiveAt: string | null
}

/**
 * 查询会话统计列表
 */
export interface ListChatStatisticsSessionParams extends ChatStatisticsQueryParams, PaginateParams {}

/**
 * 统计筛选的模型选项
 */
export interface ChatStatisticsModelOption {
  /** 模型ID */
  id: string

  /** 模型来源 */
  vendor: string

  /** 模型名称 */
  modelName: string

  /** 模型调用标识 */
  modelCode: string
}
