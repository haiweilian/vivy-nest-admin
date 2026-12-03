import { PickType } from '@nestjs/mapped-types'
import { PaginateDto } from '@vivy-common/core'
import { IsOptional, IsString, Matches, MaxLength, IsUUID } from 'class-validator'
import { AiChatSession } from '../entities/ai-chat-session.entity.js'

/** 查询个人会话 */
export class ListChatSessionDto extends PaginateDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string
}

/** 修改会话名称 */
export class UpdateChatSessionDto extends PickType(AiChatSession, ['title'] as const) {}

/** 发送或重试时冻结模型和请求身份 */
export class RetryChatRunDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(36)
  modelId: string

  @IsUUID()
  clientRequestId: string
}

/** 发送用户消息 */
export class CreateChatRunDto extends RetryChatRunDto {
  @IsString()
  @Matches(/\S/, { message: '请输入消息' })
  @MaxLength(32000)
  message: string
}
