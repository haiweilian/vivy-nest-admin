import { PickType } from '@nestjs/mapped-types'
import { PaginateDto } from '@vivy-common/core'
import { Type } from 'class-transformer'
import {
  ArrayNotEmpty,
  ArrayMaxSize,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator'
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

/** 单项审批决定 */
class ChatApprovalDecisionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  id: string

  @IsIn(['approve', 'reject'])
  decision: 'approve' | 'reject'
}

/** 单道问题的答案 */
class ChatQuestionAnswerDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  id: string

  @IsString()
  @Matches(/\S/)
  @MaxLength(32000)
  content: string
}

/** 提交当前中断的用户反馈，字段由待处理内容段的类型决定 */
export class RespondChatRunDto {
  @ValidateIf((data: RespondChatRunDto) => data.decisions !== undefined)
  @ArrayNotEmpty()
  @ArrayMaxSize(1)
  @ValidateNested({ each: true })
  @Type(() => ChatApprovalDecisionDto)
  decisions?: ChatApprovalDecisionDto[]

  @ValidateIf((data: RespondChatRunDto) => data.answers !== undefined)
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ChatQuestionAnswerDto)
  answers?: ChatQuestionAnswerDto[]
}
