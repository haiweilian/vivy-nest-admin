import { BaseBusinessEntity, BaseStatusEnum } from '@vivy-common/core'
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength, Length } from 'class-validator'
import { Column, Entity, PrimaryColumn } from 'typeorm'

/**
 * 文档空间表
 */
@Entity({ name: 'doc_space' })
export class DocSpace extends BaseBusinessEntity {
  @PrimaryColumn({
    name: 'space_id',
    type: 'varchar',
    length: 21,
    comment: '空间ID',
  })
  @IsString()
  @Length(21, 21)
  spaceId: string

  @Column({
    name: 'space_title',
    type: 'varchar',
    length: 100,
    comment: '空间标题',
  })
  @MaxLength(100)
  @IsNotEmpty()
  spaceTitle: string

  @Column({
    name: 'space_desc',
    type: 'varchar',
    length: 500,
    nullable: true,
    comment: '空间简介',
  })
  @MaxLength(500)
  @IsOptional()
  spaceDesc?: string

  @Column({
    name: 'status',
    type: 'char',
    length: 1,
    default: BaseStatusEnum.NORMAL,
    comment: '空间状态（0正常 1关闭）',
  })
  @IsEnum(BaseStatusEnum)
  status: string
}
