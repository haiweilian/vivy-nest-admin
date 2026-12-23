import { request } from '@umijs/max'
import { ContentTypeEnum, RequestEnum } from '@/enums/httpEnum'
import type { ListFileParams, FileModel, UploadBase64Params } from './model'
export * from './model'

/**
 * 查询文件列表
 */
export function listFile(params: ListFileParams) {
  return request<Pagination<FileModel>>(`/files`, {
    method: RequestEnum.GET,
    params,
  })
}

/**
 * 文件用途选项
 */
export function fileUseOptions() {
  return request<string[]>(`/files/use-options`, {
    method: RequestEnum.GET,
  })
}

/**
 * 单个文件上传
 */
export function uploadFile(data: FormData, signal?: AbortSignal) {
  return request<FileModel>(`/files/upload`, {
    method: RequestEnum.POST,
    data,
    signal,
    headers: {
      'Content-Type': ContentTypeEnum.FORM_DATA,
    },
  })
}

/**
 * 多个文件上传
 */
export function uploadFiles(data: FormData) {
  return request<FileModel[]>(`/files/uploads`, {
    method: RequestEnum.POST,
    data,
    headers: {
      'Content-Type': ContentTypeEnum.FORM_DATA,
    },
  })
}

/**
 * Base64文件上传
 */
export function uploadBase64(data: UploadBase64Params) {
  return request<FileModel>(`/files/upload-base64`, {
    method: RequestEnum.POST,
    data,
  })
}
