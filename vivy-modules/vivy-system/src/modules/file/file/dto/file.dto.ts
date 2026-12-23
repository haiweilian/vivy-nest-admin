import { PaginateDto } from '@vivy/core'
import { Allow } from 'class-validator'

/**
 * 查询文件
 */
export class ListFileDto extends PaginateDto {
  /** 文件用途 */
  @Allow()
  fileUse?: string

  /** 文件路径 */
  @Allow()
  fileUrl?: string
}
