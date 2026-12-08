import { OmitType } from '@nestjs/mapped-types'
import { PaginateDto } from '@vivy-common/core'
import { Allow, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Length, MaxLength, Min } from 'class-validator'
import { DocSpace } from '../entities/doc-space.entity.js'
import { DocSpaceShareAccessEnum } from '../space.constants.js'

/**
 * 查询文档空间
 */
export class ListDocSpaceDto extends PaginateDto {
  /** 空间标题 */
  @Allow()
  spaceTitle?: string
}

/**
 * 添加文档空间
 */
export class CreateDocSpaceDto extends OmitType(DocSpace, ['spaceId'] as const) {}

/**
 * 更新文档空间
 */
export class UpdateDocSpaceDto extends OmitType(DocSpace, ['spaceId'] as const) {}

/**
 * 添加文档空间页面
 */
export class CreateDocSpacePageDto {
  /** 所属空间ID */
  @IsString()
  @Length(21, 21)
  @IsNotEmpty()
  spaceId: string

  /** 父页面ID（0为第一层） */
  @IsOptional()
  @IsString()
  parentId?: string

  /** 页面标题 */
  @MaxLength(200)
  @IsNotEmpty()
  pageTitle: string

  /** Markdown正文 */
  @IsOptional()
  @IsString()
  content?: string
}

/**
 * 更新文档空间页面
 */
export class UpdateDocSpacePageDto {
  /** 页面标题 */
  @MaxLength(200)
  @IsNotEmpty()
  pageTitle: string

  /** Markdown正文 */
  @IsOptional()
  @IsString()
  content?: string
}

/**
 * 移动文档空间页面
 */
export class MoveDocSpacePageDto {
  /** 目标父页面ID（0为第一层） */
  @IsString()
  @IsNotEmpty()
  parentId: string

  /** 目标同级排序 */
  @IsInt()
  @Min(0)
  pageSort: number
}

/**
 * 创建文档空间分享
 */
export class CreateDocSpaceShareDto {
  /** 分享页面ID（空为整个空间） */
  @IsOptional()
  @IsString()
  @Length(21, 21)
  pageId?: string

  /** 访问方式 */
  @IsEnum(DocSpaceShareAccessEnum)
  accessType: DocSpaceShareAccessEnum
}
