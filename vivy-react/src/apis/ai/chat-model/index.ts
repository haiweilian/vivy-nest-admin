import { request } from '@umijs/max'
import { RequestEnum } from '@/enums/httpEnum'
import type {
  ChatModel,
  CreateChatModelParams,
  ListChatModelParams,
  ChatModelTestMode,
  ChatModelTestResult,
  UpdateChatModelParams,
} from './model'
export * from './model'

/**
 * 查询模型列表
 */
export function listChatModel(params: ListChatModelParams) {
  return request<Pagination<ChatModel>>(`/ai/chat-models`, {
    method: RequestEnum.GET,
    params,
  })
}

/**
 * 添加模型
 */
export function addChatModel(params: CreateChatModelParams) {
  return request(`/ai/chat-models`, {
    method: RequestEnum.POST,
    data: params,
  })
}

/**
 * 更新模型
 */
export function updateChatModel(id: string, params: UpdateChatModelParams) {
  return request(`/ai/chat-models/${id}`, {
    method: RequestEnum.PUT,
    data: params,
  })
}

/**
 * 更新模型状态
 */
export function updateChatModelStatus(id: string, status: string) {
  return request(`/ai/chat-models/${id}/status`, {
    method: RequestEnum.PUT,
    data: { status },
  })
}

/**
 * 删除模型
 */
export function deleteChatModel(id: string) {
  return request(`/ai/chat-models/${id}`, {
    method: RequestEnum.DELETE,
  })
}

/**
 * 查询模型详情
 */
export function infoChatModel(id: string) {
  return request<ChatModel>(`/ai/chat-models/${id}`, {
    method: RequestEnum.GET,
  })
}

/**
 * 测试模型连接
 */
export function testChatModel(id: string, mode: ChatModelTestMode) {
  return request<ChatModelTestResult>(`/ai/chat-models/${id}/test`, {
    method: RequestEnum.POST,
    data: { mode },
    timeout: 1000 * 45,
  })
}
