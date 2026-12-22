import { PaginateDto } from '@vivy/core'
import { Transform } from 'class-transformer'
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator'

const DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/

function optionalText({ value }: { value: unknown }) {
  if (typeof value !== 'string') return value
  const text = value.trim()
  return text ? text : undefined
}

/** 智能体统计筛选条件 */
export class ChatStatisticsQueryDto extends PaginateDto {
  /** 开始时间（YYYY-MM-DD HH:mm:ss，含） */
  @Transform(optionalText)
  @IsOptional()
  @Matches(DATE_TIME_PATTERN, { message: '开始时间格式应为 YYYY-MM-DD HH:mm:ss' })
  startTime?: string

  /** 结束时间（YYYY-MM-DD HH:mm:ss，不含） */
  @Transform(optionalText)
  @IsOptional()
  @Matches(DATE_TIME_PATTERN, { message: '结束时间格式应为 YYYY-MM-DD HH:mm:ss' })
  endTime?: string

  /** 模型ID */
  @Transform(optionalText)
  @IsOptional()
  @IsString()
  @MaxLength(36)
  modelId?: string

  /** 用户账号、昵称或用户ID */
  @Transform(optionalText)
  @IsOptional()
  @IsString()
  @MaxLength(50)
  user?: string

  /** 会话标题或会话ID */
  @Transform(optionalText)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string
}
