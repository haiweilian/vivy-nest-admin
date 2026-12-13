/**
 * 知识文档信息
 */
export interface KnowledgeDocumentModel {
  /** 文档ID */
  id: string

  /** 父文档ID */
  parentId?: string | null

  /** 文档标题 */
  title: string

  /** 文档正文 */
  content: string

  /** 索引状态 */
  status: 'pending' | 'ready' | 'failed'

  /** 创建时间 */
  createTime: string

  /** 更新时间 */
  updateTime: string
}

/**
 * 文档分片信息
 */
export interface KnowledgeChunkModel {
  /** 分片ID */
  id: string

  /** 文档ID */
  documentId: string

  /** 分片序号，从 0 开始 */
  ordinal: number

  /** 章节标题 */
  heading: string | null

  /** 分片内容 */
  content: string
}

/**
 * 查询知识文档
 */
export interface ListKnowledgeDocumentParams extends PaginateParams {
  /** 文档标题 */
  search?: string
}

/**
 * 添加知识文档
 */
export type CreateKnowledgeDocumentParams = Pick<KnowledgeDocumentModel, 'parentId' | 'title' | 'content'>

/**
 * 知识检索结果
 */
export interface KnowledgeSearchResult extends Omit<KnowledgeChunkModel, 'ordinal'> {
  /** 文档标题 */
  title: string

  /** 相似度得分 */
  score: number
}
