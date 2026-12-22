import { Controller, Get, Query } from '@nestjs/common'
import { AjaxResult } from '@vivy/core'
import { RequirePermissions } from '@vivy/security'
import { ChatStatisticsService } from './chat-statistics.service.js'
import { ChatStatisticsQueryDto } from './dto/chat-statistics.dto.js'

@Controller('ai/chat-statistics')
export class ChatStatisticsController {
  constructor(private chatStatisticsService: ChatStatisticsService) {}

  /** 统计概览 */
  @Get('overview')
  @RequirePermissions('ai:chat-statistics:list')
  async overview(@Query() query: ChatStatisticsQueryDto): Promise<AjaxResult> {
    return AjaxResult.success(await this.chatStatisticsService.overview(query))
  }

  /** 会话统计列表 */
  @Get('sessions')
  @RequirePermissions('ai:chat-statistics:list')
  async sessions(@Query() query: ChatStatisticsQueryDto): Promise<AjaxResult> {
    return AjaxResult.success(await this.chatStatisticsService.sessions(query))
  }

  /** 模型筛选选项 */
  @Get('models')
  @RequirePermissions('ai:chat-statistics:list')
  async models(): Promise<AjaxResult> {
    return AjaxResult.success(await this.chatStatisticsService.models())
  }
}
