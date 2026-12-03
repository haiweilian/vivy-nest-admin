import { IsArray, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'
import { Column, Entity, Index, PrimaryColumn } from 'typeorm'
import { BaseTimePostgresEntity } from '../../../base/entities/base-time-postgres.entity.js'
import type { AgentPart } from '../schemas.js'
import { agentMessageStatusSchema } from '../schemas.js'

/** AI聊天消息表 */
@Entity({ name: 'ai_chat_message' })
@Index('uq_ai_chat_message_sequence', ['sessionId', 'sequence'], { unique: true })
export class AiChatMessage extends BaseTimePostgresEntity {
  @PrimaryColumn({
    name: 'id',
    type: 'varchar',
    length: 36,
    comment: '消息ID',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  id: string

  @Column({
    name: 'session_id',
    type: 'varchar',
    length: 36,
    comment: '会话ID',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  sessionId: string

  @Column({
    name: 'run_id',
    type: 'varchar',
    length: 36,
    nullable: true,
    comment: '运行ID',
  })
  @IsOptional()
  @IsString()
  @MaxLength(36)
  runId: string | null

  @Column({
    name: 'sequence',
    type: 'integer',
    comment: '消息序号',
  })
  @IsInt()
  sequence: number

  @Column({
    name: 'role',
    type: 'varchar',
    length: 20,
    comment: '消息角色',
  })
  @IsIn(['user', 'assistant'])
  role: 'user' | 'assistant'

  @Column({
    name: 'parts',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
    comment: '有序消息内容',
  })
  @IsArray()
  parts: AgentPart[]

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    comment: '消息状态',
  })
  @IsIn(agentMessageStatusSchema.options)
  status: 'complete' | 'streaming' | 'failed' | 'cancelled'

  @Column({
    name: 'error',
    type: 'text',
    nullable: true,
    comment: '错误信息',
  })
  @IsOptional()
  @IsString()
  error: string | null
}
