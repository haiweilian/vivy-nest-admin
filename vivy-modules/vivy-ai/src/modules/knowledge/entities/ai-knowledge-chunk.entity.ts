import { Column, Entity, Index, PrimaryColumn } from 'typeorm'

/** 文档分片 */
@Entity({ name: 'ai_knowledge_chunk' })
@Index('uq_ai_knowledge_chunk_order', ['documentId', 'ordinal'], { unique: true })
export class AiKnowledgeChunk {
  @PrimaryColumn({
    name: 'id',
    type: 'uuid',
    comment: '片段和向量共用的ID',
  })
  id: string

  @Column({
    name: 'document_id',
    type: 'uuid',
    comment: '文档ID',
  })
  documentId: string

  @Column({
    name: 'ordinal',
    type: 'int',
    comment: '片段顺序',
  })
  ordinal: number

  @Column({
    name: 'heading',
    type: 'text',
    nullable: true,
    comment: '标题路径',
  })
  heading: string | null

  @Column({
    name: 'content',
    type: 'text',
    comment: '片段正文',
  })
  content: string
}
