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
 * 查询统计概览
 */
export function getChatStatisticsOverview(params: ChatStatisticsQueryParams) {
  return request<ChatStatisticsOverview>(`/ai/chat-statistics/overview`, {
    method: RequestEnum.GET,
    params,
  })
}

/**
 * 查询会话统计列表
 */
export function listChatStatisticsSession(params: ListChatStatisticsSessionParams) {
  return request<Pagination<ChatStatisticsSession>>(`/ai/chat-statistics/sessions`, {
    method: RequestEnum.GET,
    params,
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
