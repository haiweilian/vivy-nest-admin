import { PaginateDto } from '@vivy/core'
import { IsOptional, IsString, MaxLength } from 'class-validator'

/** 智能体统计筛选条件 */
export class ChatStatisticsQueryDto extends PaginateDto {
  /** 开始时间（YYYY-MM-DD HH:mm:ss，含） */
  @IsOptional()
  @IsString()
  startTime?: string

  /** 结束时间（YYYY-MM-DD HH:mm:ss，不含） */
  @IsOptional()
  @IsString()
  endTime?: string

  /** 模型ID */
  @IsOptional()
  @IsString()
  @MaxLength(36)
  modelId?: string

  /** 用户账号、昵称或用户ID */
  @IsOptional()
  @IsString()
  @MaxLength(50)
  user?: string

  /** 会话标题或会话ID */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string
}
