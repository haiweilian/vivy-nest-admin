/**
 * 文档空间信息
 */
export interface DocSpaceModel {
  /** 空间ID */
  spaceId: string

  /** 空间标题 */
  spaceTitle: string

  /** 空间简介 */
  spaceDesc?: string

  /** 空间状态（0正常 1关闭） */
  status: string

  /** 页面数量 */
  pageCount?: number

  /** 创建者 */
  createBy?: string

  /** 创建者名称 */
  createByName?: string

  /** 更新者 */
  updateBy?: string

  /** 更新者名称 */
  updateByName?: string

  /** 创建时间 */
  createTime?: string

  /** 更新时间 */
  updateTime?: string
}

/**
 * 查询文档空间
 */
export interface ListDocSpaceParams extends PaginateParams {
  /** 空间标题 */
  spaceTitle?: string
}

/**
 * 添加文档空间
 */
export interface CreateDocSpaceParams {
  /** 空间标题 */
  spaceTitle: string

  /** 空间简介 */
  spaceDesc?: string

  /** 空间状态（0正常 1关闭） */
  status: string
}

/**
 * 更新文档空间
 */
export type UpdateDocSpaceParams = CreateDocSpaceParams

/**
 * 文档空间页面节点
 */
export interface DocSpacePageNode {
  /** 页面ID */
  pageId: string

  /** 父页面ID（0为空间第一层） */
  parentId: string

  /** 页面标题 */
  pageTitle: string

  /** 同级排序 */
  pageSort: number

  /** 更新者 */
  updateBy?: string

  /** 创建者名称 */
  createByName?: string

  /** 更新者名称 */
  updateByName?: string

  /** 更新时间 */
  updateTime: string
}

/**
 * 文档空间页面详情
 */
export interface DocSpacePageDetail extends DocSpacePageNode {
  /** 所属空间ID */
  spaceId: string

  /** Markdown正文 */
  content?: string
}

/**
 * 添加文档空间页面
 */
export interface CreateDocSpacePageParams {
  /** 所属空间ID */
  spaceId: string

  /** 父页面ID（0为第一层） */
  parentId?: string

  /** 页面标题 */
  pageTitle: string

  /** Markdown正文 */
  content?: string
}

/**
 * 更新文档空间页面
 */
export interface UpdateDocSpacePageParams {
  /** 页面标题 */
  pageTitle: string

  /** Markdown正文 */
  content?: string
}

/**
 * 移动文档空间页面
 */
export interface MoveDocSpacePageParams {
  /** 目标父页面ID（0为第一层） */
  parentId: string

  /** 目标同级排序 */
  pageSort: number
}

/**
 * 文档空间分享访问方式
 */
export type DocSpaceShareAccessType = 'public' | 'login'

/**
 * 文档空间分享信息
 */
export interface DocSpaceShareModel {
  /** 分享ID */
  shareId: string

  /** 所属空间ID */
  spaceId: string

  /** 分享页面ID（空为整个空间） */
  pageId?: string

  /** 分享标识 */
  shareToken: string

  /** 访问方式 */
  accessType: DocSpaceShareAccessType

  /** 分享状态（0正常 1关闭） */
  status: string

  /** 创建者 */
  createBy?: string

  /** 创建时间 */
  createTime?: string
}

/**
 * 创建文档空间分享
 */
export interface CreateDocSpaceShareParams {
  /** 分享页面ID（空为整个空间） */
  pageId?: string

  /** 访问方式 */
  accessType: DocSpaceShareAccessType
}

/**
 * 分享元信息
 */
export interface DocSpaceShareMetaModel {
  /** 空间ID */
  spaceId: string

  /** 空间标题 */
  spaceTitle: string

  /** 空间简介 */
  spaceDesc?: string

  /** 访问方式 */
  accessType: DocSpaceShareAccessType

  /** 分享范围（space整个空间 page单个页面） */
  scope: 'space' | 'page'

  /** 单页分享的页面ID */
  pageId?: string

  /** 整个空间分享的页面树 */
  pages: DocSpacePageNode[]
}
