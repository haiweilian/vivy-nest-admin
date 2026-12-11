import { Injectable, ValidationPipe } from '@nestjs/common'
import type { PipeTransform } from '@nestjs/common'
import { PickType } from '@nestjs/mapped-types'
import { PaginateDto, ServiceException } from '@vivy-common/core'
import { Type } from 'class-transformer'
import {
  ArrayNotEmpty,
  Equals,
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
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

/** 发送和重试都会创建新运行，使用请求 ID 识别重复提交。 */
class NewChatRunDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(36)
  modelId: string

  @IsUUID()
  clientRequestId: string
}

/** 发送新的一条用户消息。 */
export class SendChatRunDto extends NewChatRunDto {
  @Equals('send')
  action: 'send'

  @IsString()
  @Matches(/\S/, { message: '请输入消息' })
  @MaxLength(32000)
  message: string
}

/** 使用指定运行的用户消息重新生成一条回复。 */
export class RetryChatRunDto extends NewChatRunDto {
  @Equals('retry')
  action: 'retry'

  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  runId: string
}

/** 订阅已存在的运行。 */
export class ResumeChatRunDto {
  @Equals('resume')
  action: 'resume'

  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  runId: string
}

/** 单项审批决定。 */
class ChatApprovalDecisionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  id: string

  @IsIn(['approved', 'rejected'])
  value: 'approved' | 'rejected'
}

/** 对当前待审批项提交同意或拒绝。 */
export class ApprovalChatRunDto {
  @Equals('approval')
  action: 'approval'

  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  runId: string

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ChatApprovalDecisionDto)
  decision: ChatApprovalDecisionDto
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

/** 一次提交当前询问的所有答案。 */
export class QuestionChatRunDto {
  @Equals('question')
  action: 'question'

  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  runId: string

  @ArrayNotEmpty()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ChatQuestionAnswerDto)
  answers: ChatQuestionAnswerDto[]
}

const actionDtos = {
  send: SendChatRunDto,
  retry: RetryChatRunDto,
  resume: ResumeChatRunDto,
  approval: ApprovalChatRunDto,
  question: QuestionChatRunDto,
}

export type ChatRunDto = InstanceType<(typeof actionDtos)[keyof typeof actionDtos]>

/** 联合类型在运行时没有类信息，先按 action 选类，再让 class-validator 校验其字段。 */
@Injectable()
export class ChatRunValidationPipe implements PipeTransform<unknown, Promise<ChatRunDto>> {
  private readonly validation = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    stopAtFirstError: true,
    exceptionFactory: ([error]) =>
      new ServiceException(Object.values(error?.constraints ?? {})[0] ?? '聊天请求参数无效'),
  })

  transform(body: unknown): Promise<ChatRunDto> {
    const action = (body as { action?: unknown } | null)?.action
    if (Array.isArray(body) || typeof action !== 'string' || !Object.hasOwn(actionDtos, action)) {
      throw new ServiceException('聊天操作无效')
    }

    return this.validation.transform(body, { type: 'body', metatype: actionDtos[action as keyof typeof actionDtos] })
  }
}
