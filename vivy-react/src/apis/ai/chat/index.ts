import { request } from '@umijs/max'
import { RequestEnum } from '@/enums/httpEnum'
import type { AgentModel, AgentRun, AgentSession, ChatHistory } from './model'
export * from './model'

/** 仅查询聊天允许的模型展示字段 */
export function listChatModels() {
  return request<AgentModel[]>('/ai/chat/models')
}

/** 查询个人会话 */
export function listChatSessions(params: PaginateParams & { search?: string }) {
  return request<Pagination<AgentSession>>('/ai/chat/sessions', { params })
}

/** 新建会话 */
export function addChatSession() {
  return request<AgentSession>('/ai/chat/sessions', { method: RequestEnum.POST })
}

/** 重命名会话 */
export function updateChatSession(id: string, params: { title: string }) {
  return request<AgentSession>(`/ai/chat/sessions/${id}`, { method: RequestEnum.PUT, data: params })
}

/** 删除已停止的会话 */
export function deleteChatSession(id: string) {
  return request(`/ai/chat/sessions/${id}`, { method: RequestEnum.DELETE })
}

/** 读取会话的消息记录与最近一次运行 */
export function listChatMessage(id: string) {
  return request<ChatHistory>(`/ai/chat/sessions/${id}/messages`)
}

/** 提交取消意图，流连接继续等待最终结果 */
export function cancelChatRun(id: string, runId: string) {
  return request<AgentRun>(`/ai/chat/sessions/${id}/runs/${runId}/cancel`, { method: RequestEnum.POST })
}
