import type { UserNickNameFields } from '../../system/user/user-resolve.service.js'
import type { DocSpace } from './entities/doc-space.entity.js'

/**
 * 文档空间列表项
 */
export interface DocSpaceListItem extends DocSpace, UserNickNameFields {
  /** 页面数量 */
  pageCount: number
}

/**
 * 文档空间页面树节点
 */
export interface DocSpacePageNode extends UserNickNameFields {
  /** 页面ID */
  pageId: string

  /** 父页面ID */
  parentId: string

  /** 页面标题 */
  pageTitle: string

  /** 同级排序 */
  pageSort: number

  /** 更新者 */
  updateBy?: string

  /** 更新时间 */
  updateTime: string
}

/**
 * 分享元信息
 */
export interface DocSpaceShareMeta {
  /** 空间ID */
  spaceId: string

  /** 空间标题 */
  spaceTitle: string

  /** 空间简介 */
  spaceDesc?: string

  /** 访问方式 */
  accessType: string

  /** 分享范围（space整个空间 page单个页面） */
  scope: 'space' | 'page'

  /** 单页分享的页面ID */
  pageId?: string

  /** 整个空间分享的页面树 */
  pages: DocSpacePageNode[]
}
