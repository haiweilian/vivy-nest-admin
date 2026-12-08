import { Controller, Get, Param, Req } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { AjaxResult } from '@vivy-common/core'
import { Public } from '@vivy-common/security'
import type { Request } from 'express'
import { SpaceService } from './space.service.js'

/**
 * 文档空间分享（只读）
 * @author vivy
 */
@ApiTags('文档空间分享')
@Controller('share')
export class SpaceShareController {
  constructor(private spaceService: SpaceService) {}

  /**
   * 分享元信息
   * @param shareToken 分享标识
   * @returns 分享元信息
   */
  @Public()
  @Get(':shareToken')
  async meta(@Param('shareToken') shareToken: string, @Req() request: Request): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.resolveShare(shareToken, request))
  }

  /**
   * 分享页面详情
   * @param shareToken 分享标识
   * @param pageId 页面ID
   * @returns 页面详情
   */
  @Public()
  @Get(':shareToken/pages/:pageId')
  async page(
    @Param('shareToken') shareToken: string,
    @Param('pageId') pageId: string,
    @Req() request: Request
  ): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.resolveSharePage(shareToken, pageId, request))
  }
}
