import { request } from '@umijs/max'
import { RequestEnum } from '@/enums/httpEnum'
import type {
  KnowledgeChunkModel,
  KnowledgeDocumentModel,
  CreateKnowledgeDocumentParams,
  KnowledgeSearchResult,
  ListKnowledgeDocumentParams,
} from './model'
export * from './model'

/**
 * 查询知识文档列表
 */
export function listKnowledgeDocument(params: ListKnowledgeDocumentParams) {
  return request<Pagination<KnowledgeDocumentModel>>(`/ai/knowledge/documents`, {
    method: RequestEnum.GET,
    params,
  })
}

/**
 * 添加知识文档
 */
export function addKnowledgeDocument(params: CreateKnowledgeDocumentParams) {
  return request<{ id: string }>(`/ai/knowledge/documents`, {
    method: RequestEnum.POST,
    data: params,
  })
}

/**
 * 删除知识文档
 */
export function deleteKnowledgeDocument(id: string) {
  return request(`/ai/knowledge/documents/${id}`, {
    method: RequestEnum.DELETE,
  })
}

/**
 * 查询知识文档详情
 */
export function infoKnowledgeDocument(id: string) {
  return request<KnowledgeDocumentModel>(`/ai/knowledge/documents/${id}`, {
    method: RequestEnum.GET,
  })
}

/**
 * 重建文档索引
 */
export function reindexKnowledgeDocument(id: string) {
  return request(`/ai/knowledge/documents/${id}/reindex`, {
    method: RequestEnum.POST,
  })
}

/**
 * 查询文档分片列表
 */
export function listKnowledgeChunk(id: string, params: PaginateParams) {
  return request<Pagination<KnowledgeChunkModel>>(`/ai/knowledge/documents/${id}/chunks`, {
    method: RequestEnum.GET,
    params,
  })
}

/**
 * 检索知识文档
 */
export function searchKnowledge(query: string) {
  return request<KnowledgeSearchResult[]>(`/ai/knowledge/search`, {
    method: RequestEnum.POST,
    data: { query },
    timeout: 1000 * 60,
  })
}
