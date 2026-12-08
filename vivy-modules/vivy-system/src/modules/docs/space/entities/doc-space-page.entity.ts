import { BaseBusinessEntity } from '@vivy-common/core'
import { IsInt, IsNotEmpty, IsString, Length, MaxLength } from 'class-validator'
import { Column, Entity, Index, PrimaryColumn } from 'typeorm'

/**
 * 文档空间页面表
 */
@Entity({ name: 'doc_space_page' })
@Index('idx_doc_space_page_tree', ['spaceId', 'parentId', 'pageSort'])
export class DocSpacePage extends BaseBusinessEntity {
  @PrimaryColumn({
    name: 'page_id',
    type: 'varchar',
    length: 21,
    comment: '页面ID',
  })
  @IsString()
  @Length(21, 21)
  pageId: string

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
    name: 'parent_id',
    type: 'varchar',
    length: 21,
    default: '0',
    comment: '父页面ID（0为空间第一层）',
  })
  @IsString()
  parentId: string

  @Column({
    name: 'page_sort',
    type: 'int',
    default: 0,
    comment: '同级排序',
  })
  @IsInt()
  pageSort: number

  @Column({
    name: 'page_title',
    type: 'varchar',
    length: 200,
    comment: '页面标题',
  })
  @MaxLength(200)
  @IsNotEmpty()
  pageTitle: string

  @Column({
    name: 'content',
    type: 'longtext',
    nullable: true,
    comment: 'Markdown正文',
  })
  content?: string
}
