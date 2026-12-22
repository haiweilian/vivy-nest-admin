import { OmitType, PartialType, PickType } from '@nestjs/mapped-types'
import { PaginateDto } from '@vivy/core'
import { Allow, IsEnum } from 'class-validator'
import { ChatModelTestMode } from '../chat-model.types.js'
import type { ChatModelProvider } from '../chat-model.types.js'
import { AiChatModel } from '../entities/ai-chat-model.entity.js'

/**
 * 查询模型
 */
export class ListChatModelDto extends PaginateDto {
  /** 搜索模型名称、来源或调用标识 */
  @Allow()
  search?: string

  /** 模型适配器 */
  @Allow()
  provider?: ChatModelProvider

  /** 模型状态（0启用 1停用） */
  @Allow()
  status?: string
}

/**
 * 添加模型
 */
export class CreateChatModelDto extends OmitType(AiChatModel, ['id'] as const) {}

/**
 * 更新模型，支持部分提交
 */
export class UpdateChatModelDto extends PartialType(CreateChatModelDto) {}

/**
 * 更新模型状态
 */
export class UpdateChatModelStatusDto extends PickType(AiChatModel, ['status'] as const) {}

/**
 * 测试已保存的模型连接
 */
export class TestChatModelDto {
  /** 测试类型：流式文本或工具调用 */
  @IsEnum(ChatModelTestMode, { message: '模型测试类型无效' })
  mode: ChatModelTestMode = ChatModelTestMode.CHAT
}
