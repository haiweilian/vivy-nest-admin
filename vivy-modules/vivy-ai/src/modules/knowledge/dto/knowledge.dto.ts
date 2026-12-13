import { PickType } from '@nestjs/mapped-types'
import { PaginateDto } from '@vivy-common/core'
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator'
import { AiKnowledgeDocument } from '../entities/ai-knowledge-document.entity.js'

/** 查询文档 */
export class ListKnowledgeDocumentDto extends PaginateDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string
}

/** 保存文档 */
export class AddKnowledgeDocumentDto extends PickType(AiKnowledgeDocument, ['parentId', 'title', 'content'] as const) {}

/** 检索知识库 */
export class SearchKnowledgeDto {
  @IsString()
  @Matches(/\S/, { message: '请输入检索内容' })
  @MaxLength(480)
  query: string
}
