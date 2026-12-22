import { DateTimeTransformer } from '@vivy/core'
import { Allow, IsIn, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator'
import { Column, Entity, Index, PrimaryColumn } from 'typeorm'
import { BaseTimePostgresEntity } from '../../../base/entities/base-time-postgres.entity.js'
import type { AgentContext, AgentRunStatus } from '../schemas.js'
import { agentRunStatusSchema } from '../schemas.js'

/** AI聊天运行表 */
@Entity({ name: 'ai_chat_run' })
@Index('idx_ai_chat_run_create_time', ['createTime'])
@Index('uq_ai_chat_run_request', ['sessionId', 'clientRequestId'], { unique: true })
@Index('uq_ai_chat_run_running', ['sessionId'], { unique: true, where: "status = 'running' OR interrupt IS NOT NULL" })
export class AiChatRun extends BaseTimePostgresEntity {
  @PrimaryColumn({
    name: 'id',
    type: 'varchar',
    length: 36,
    comment: '运行ID',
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
    name: 'client_request_id',
    type: 'varchar',
    length: 36,
    comment: '幂等请求ID',
  })
  @IsUUID()
  clientRequestId: string

  @Column({
    name: 'model_id',
    type: 'varchar',
    length: 36,
    nullable: true,
    comment: '模型ID',
  })
  @IsOptional()
  @IsString()
  @MaxLength(36)
  modelId: string | null

  @Column({
    name: 'user_message_id',
    type: 'varchar',
    length: 36,
    comment: '用户消息ID',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  userMessageId: string

  @Column({
    name: 'assistant_message_id',
    type: 'varchar',
    length: 36,
    comment: '助手消息ID',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  assistantMessageId: string

  @Column({
    name: 'retry_of',
    type: 'varchar',
    length: 36,
    nullable: true,
    comment: '重试来源',
  })
  @IsOptional()
  @IsString()
  @MaxLength(36)
  retryOf: string | null

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    comment: '运行状态',
  })
  @IsIn(agentRunStatusSchema.options)
  status: AgentRunStatus

  @Column({
    name: 'context',
    type: 'jsonb',
    comment: '冻结的执行上下文',
  })
  @IsObject()
  context: AgentContext

  @Column({
    name: 'base_checkpoint_id',
    type: 'varchar',
    length: 100,
    nullable: true,
    comment: '本轮起点检查点',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  baseCheckpointId: string | null

  @Column({
    name: 'interrupt',
    type: 'jsonb',
    nullable: true,
    select: false,
    comment: '待用户处理的中断现场',
  })
  interrupt?: { checkpointId: string; interruptId: string } | null

  @Column({
    name: 'cancel_requested_at',
    type: 'timestamp',
    comment: '取消请求时间',
    nullable: true,
    transformer: DateTimeTransformer,
  })
  @IsOptional()
  @IsString()
  cancelRequestedAt: string | null

  @Column({
    name: 'finished_at',
    type: 'timestamp',
    comment: '结束时间',
    nullable: true,
    transformer: DateTimeTransformer,
  })
  @IsOptional()
  @IsString()
  finishedAt: string | null

  @Column({
    name: 'usage',
    type: 'jsonb',
    nullable: true,
    comment: '模型用量',
  })
  @Allow()
  usage: unknown | null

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
