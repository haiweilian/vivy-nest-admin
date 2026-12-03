import { DateTimeTransformer } from '@vivy-common/core'
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator'
import { Column, Entity, Index, PrimaryColumn } from 'typeorm'
import { BaseTimePostgresEntity } from '../../../base/entities/base-time-postgres.entity.js'

/** AI聊天会话表 */
@Entity({ name: 'ai_chat_session' })
@Index('idx_ai_chat_session_owner', ['userId', 'deleted'])
export class AiChatSession extends BaseTimePostgresEntity {
  @PrimaryColumn({
    name: 'id',
    type: 'varchar',
    length: 36,
    comment: '会话ID',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  id: string

  @Column({
    name: 'user_id',
    type: 'varchar',
    length: 36,
    comment: '系统用户ID',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  userId: string

  @Column({
    name: 'title',
    type: 'varchar',
    length: 100,
    default: '新对话',
    comment: '会话标题',
  })
  @IsString()
  @Matches(/\S/, { message: '请输入会话名称' })
  @MaxLength(100)
  title: string

  @Column({
    name: 'deleted',
    type: 'boolean',
    default: false,
    comment: '是否删除',
  })
  @IsBoolean()
  deleted: boolean

  @Column({
    name: 'last_message_at',
    type: 'timestamp',
    comment: '最近消息时间',
    nullable: true,
    transformer: DateTimeTransformer,
  })
  @IsOptional()
  @IsString()
  lastMessageAt: string | null

  @Column({
    name: 'checkpoint_id',
    type: 'varchar',
    length: 100,
    nullable: true,
    comment: '最后成功检查点',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  checkpointId: string | null
}
