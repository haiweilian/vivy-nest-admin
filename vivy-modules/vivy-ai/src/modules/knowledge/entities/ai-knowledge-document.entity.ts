import { IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator'
import { Column, Entity, Index, PrimaryColumn } from 'typeorm'
import { BaseTimePostgresEntity } from '../../../base/entities/base-time-postgres.entity.js'

/** AI知识库文档表 */
@Entity({ name: 'ai_knowledge_document' })
@Index('idx_ai_knowledge_document_list', ['createTime', 'id'])
@Index('idx_ai_knowledge_document_parent', ['parentId'])
@Index('idx_ai_knowledge_document_queue', ['updateTime', 'id'], { where: "status = 'pending'" })
export class AiKnowledgeDocument extends BaseTimePostgresEntity {
  @PrimaryColumn({
    name: 'id',
    type: 'uuid',
    comment: '文档ID',
  })
  @IsUUID()
  id: string

  @Column({
    name: 'parent_id',
    type: 'uuid',
    nullable: true,
    comment: '父文档ID',
  })
  @IsOptional()
  @IsUUID()
  parentId: string | null

  @Column({
    name: 'status',
    type: 'varchar',
    length: 12,
    default: 'pending',
    comment: '索引状态',
  })
  status: 'pending' | 'ready' | 'failed'

  @Column({
    name: 'title',
    type: 'varchar',
    length: 200,
    comment: '文档标题',
  })
  @IsString()
  @Matches(/\S/, { message: '请输入文档标题' })
  @MaxLength(200)
  title: string

  @Column({
    name: 'content',
    type: 'text',
    select: false,
    comment: '文档原文',
  })
  @IsString()
  @Matches(/\S/, { message: '文档正文不能为空' })
  @MaxLength(500_000)
  content: string
}
