import { BaseBusinessEntity, BaseStatusEnum } from '@vivy-common/core'
import { IsEnum, IsOptional, IsString, Length } from 'class-validator'
import { Column, Entity, Index, PrimaryColumn } from 'typeorm'
import { DocSpaceShareAccessEnum } from '../space.constants.js'

/**
 * 文档空间分享表
 */
@Entity({ name: 'doc_space_share' })
export class DocSpaceShare extends BaseBusinessEntity {
  @PrimaryColumn({
    name: 'share_id',
    type: 'varchar',
    length: 21,
    comment: '分享ID',
  })
  @IsString()
  @Length(21, 21)
  shareId: string

  @Column({
    name: 'space_id',
    type: 'varchar',
    length: 21,
    comment: '所属空间ID',
  })
  @IsString()
  @Length(21, 21)
  spaceId: string

  @Column({
    name: 'page_id',
    type: 'varchar',
    length: 21,
    nullable: true,
    comment: '分享页面ID（空为整个空间）',
  })
  @IsOptional()
  @IsString()
  pageId?: string

  @Index('uk_doc_space_share_token', { unique: true })
  @Column({
    name: 'share_token',
    type: 'varchar',
    length: 32,
    comment: '分享标识',
  })
  @IsString()
  @Length(32, 32)
  shareToken: string

  @Column({
    name: 'access_type',
    type: 'varchar',
    length: 10,
    comment: '访问方式（public公开 login登录）',
  })
  @IsEnum(DocSpaceShareAccessEnum)
  accessType: string

  @Column({
    name: 'status',
    type: 'char',
    length: 1,
    default: BaseStatusEnum.NORMAL,
    comment: '分享状态（0正常 1关闭）',
  })
  @IsEnum(BaseStatusEnum)
  status: string
}
