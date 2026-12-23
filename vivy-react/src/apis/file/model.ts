/**
 * 文件信息
 */
export interface FileModel extends BaseTimeEntity {
  /** 文件ID */
  fileId: number

  /** 文件用途 */
  fileUse: string

  /** 文件路径 */
  fileUrl: string

  /** 文件名称 */
  fileName: string

  /** 文件大小 */
  fileSize: number

  /** 文件类型 */
  fileType: string

  /** 媒体宽度（像素） */
  fileWidth: number | null

  /** 媒体高度（像素） */
  fileHeight: number | null

  /** 创建者 */
  createBy: string | null

  /** 更新者 */
  updateBy: string | null
}

/**
 * 查询文件
 */
export interface ListFileParams extends PaginateParams {
  /** 文件用途 */
  fileUse?: string

  /** 文件路径 */
  fileUrl?: string

  /** 文件名称 */
  fileName?: string

  /** 文件原始名称 */
  fileOriginalName?: string

  /** 文件大小 */
  fileSize?: number

  /** 文件类型 */
  fileType?: string
}

/** Base64 文件上传 */
export interface UploadBase64Params {
  file: string
  path?: string
  fileUse?: string
}
