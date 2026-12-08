import { request } from '@umijs/max'
import { RequestEnum } from '@/enums/httpEnum'
import type {
  CreateDocSpacePageParams,
  CreateDocSpaceParams,
  CreateDocSpaceShareParams,
  DocSpaceModel,
  DocSpacePageDetail,
  DocSpacePageNode,
  DocSpaceShareMetaModel,
  DocSpaceShareModel,
  ListDocSpaceParams,
  MoveDocSpacePageParams,
  UpdateDocSpacePageParams,
  UpdateDocSpaceParams,
} from './model'
export * from './model'

/**
 * 查询文档空间列表
 */
export function listDocSpace(params: ListDocSpaceParams) {
  return request<Pagination<DocSpaceModel>>(`/doc/space`, {
    method: RequestEnum.GET,
    params,
  })
}

/**
 * 添加文档空间
 */
export function addDocSpace(params: CreateDocSpaceParams) {
  return request<string>(`/doc/space`, {
    method: RequestEnum.POST,
    data: params,
  })
}

/**
 * 更新文档空间
 */
export function updateDocSpace(spaceId: string, params: UpdateDocSpaceParams) {
  return request(`/doc/space/${spaceId}`, {
    method: RequestEnum.PUT,
    data: params,
  })
}

/**
 * 删除文档空间
 */
export function deleteDocSpace(spaceIds: string | string[]) {
  return request(`/doc/space/${spaceIds}`, {
    method: RequestEnum.DELETE,
  })
}

/**
 * 查询文档空间详情
 */
export function infoDocSpace(spaceId: string) {
  return request<DocSpaceModel>(`/doc/space/${spaceId}`, {
    method: RequestEnum.GET,
  })
}

/**
 * 查询文档空间页面树
 */
export function listDocSpacePages(spaceId: string) {
  return request<DocSpacePageNode[]>(`/doc/space/${spaceId}/pages`, {
    method: RequestEnum.GET,
  })
}

/**
 * 添加文档空间页面
 */
export function addDocSpacePage(params: CreateDocSpacePageParams) {
  return request<string>(`/doc/space/pages`, {
    method: RequestEnum.POST,
    data: params,
  })
}

/**
 * 更新文档空间页面
 */
export function updateDocSpacePage(pageId: string, params: UpdateDocSpacePageParams) {
  return request(`/doc/space/pages/${pageId}`, {
    method: RequestEnum.PUT,
    data: params,
  })
}

/**
 * 移动文档空间页面
 */
export function moveDocSpacePage(pageId: string, params: MoveDocSpacePageParams) {
  return request(`/doc/space/pages/${pageId}/move`, {
    method: RequestEnum.PUT,
    data: params,
  })
}

/**
 * 删除文档空间页面
 */
export function deleteDocSpacePage(pageId: string) {
  return request(`/doc/space/pages/${pageId}`, {
    method: RequestEnum.DELETE,
  })
}

/**
 * 查询文档空间页面详情
 */
export function infoDocSpacePage(pageId: string) {
  return request<DocSpacePageDetail>(`/doc/space/pages/${pageId}`, {
    method: RequestEnum.GET,
  })
}

/**
 * 查询文档空间分享列表
 */
export function listDocSpaceShares(spaceId: string) {
  return request<DocSpaceShareModel[]>(`/doc/space/${spaceId}/shares`, {
    method: RequestEnum.GET,
  })
}

/**
 * 创建文档空间分享
 */
export function addDocSpaceShare(spaceId: string, params: CreateDocSpaceShareParams) {
  return request<DocSpaceShareModel>(`/doc/space/${spaceId}/shares`, {
    method: RequestEnum.POST,
    data: params,
  })
}

/**
 * 关闭文档空间分享
 */
export function closeDocSpaceShare(shareId: string) {
  return request(`/doc/space/shares/${shareId}/close`, {
    method: RequestEnum.PUT,
  })
}

/**
 * 重新开启文档空间分享
 */
export function openDocSpaceShare(shareId: string) {
  return request(`/doc/space/shares/${shareId}/open`, {
    method: RequestEnum.PUT,
  })
}

/**
 * 查询分享元信息
 */
export function infoDocSpaceShare(shareToken: string) {
  return request<DocSpaceShareMetaModel>(`/share/${shareToken}`, {
    method: RequestEnum.GET,
    skipErrorHandler: true,
  })
}

/**
 * 查询分享页面详情
 */
export function infoDocSpaceSharePage(shareToken: string, pageId: string) {
  return request<DocSpacePageDetail>(`/share/${shareToken}/pages/${pageId}`, {
    method: RequestEnum.GET,
    skipErrorHandler: true,
  })
}
