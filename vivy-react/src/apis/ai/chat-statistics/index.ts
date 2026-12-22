import { request } from '@umijs/max'
import { RequestEnum } from '@/enums/httpEnum'
import type {
  ChatStatisticsModelOption,
  ChatStatisticsOverview,
  ChatStatisticsQueryParams,
  ChatStatisticsSession,
  ListChatStatisticsSessionParams,
} from './model'
export * from './model'

/**
 * 整理统计查询参数
 */
function compactQuery(params: ChatStatisticsQueryParams) {
  const { modelId, user, search, ...rest } = params
  return {
    ...rest,
    modelId: modelId || undefined,
    user: user?.trim() || undefined,
    search: search?.trim() || undefined,
  }
}

/**
 * 查询统计概览
 */
export function getChatStatisticsOverview(params: ChatStatisticsQueryParams) {
  return request<ChatStatisticsOverview>(`/ai/chat-statistics/overview`, {
    method: RequestEnum.GET,
    params: compactQuery(params),
  })
}

/**
 * 查询会话统计列表
 */
export function listChatStatisticsSession(params: ListChatStatisticsSessionParams) {
  const { page, limit, ...filters } = params
  return request<Pagination<ChatStatisticsSession>>(`/ai/chat-statistics/sessions`, {
    method: RequestEnum.GET,
    params: { ...compactQuery(filters), page, limit },
  })
}

/**
 * 查询统计筛选的模型选项
 */
export function listChatStatisticsModel() {
  return request<ChatStatisticsModelOption[]>(`/ai/chat-statistics/models`, {
    method: RequestEnum.GET,
  })
}
