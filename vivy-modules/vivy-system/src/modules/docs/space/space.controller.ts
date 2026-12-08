import { Body, Controller, Delete, Get, Param, ParseArrayPipe, Post, Put, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { AjaxResult, BaseStatusEnum, SecurityContext } from '@vivy-common/core'
import { Log, OperType } from '@vivy-common/logger'
import { RequirePermissions } from '@vivy-common/security'
import {
  CreateDocSpaceDto,
  CreateDocSpacePageDto,
  CreateDocSpaceShareDto,
  ListDocSpaceDto,
  MoveDocSpacePageDto,
  UpdateDocSpaceDto,
  UpdateDocSpacePageDto,
} from './dto/doc-space.dto.js'
import { SpaceService } from './space.service.js'

/**
 * 文档空间
 * @author vivy
 */
@ApiTags('文档空间')
@ApiBearerAuth()
@Controller('doc/space')
export class SpaceController {
  constructor(
    private spaceService: SpaceService,
    private securityContext: SecurityContext
  ) {}

  /**
   * 文档空间列表
   * @param space 空间信息
   * @returns 空间列表
   */
  @Get()
  @RequirePermissions('doc:space:list')
  async list(@Query() space: ListDocSpaceDto): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.list(space))
  }

  /**
   * 添加文档空间
   * @param space 空间信息
   */
  @Post()
  @Log({ title: '文档空间', operType: OperType.INSERT })
  @RequirePermissions('doc:space:add')
  async add(@Body() space: CreateDocSpaceDto): Promise<AjaxResult> {
    space.createBy = this.securityContext.getUserName()
    space.updateBy = this.securityContext.getUserName()
    return AjaxResult.success(await this.spaceService.add(space))
  }

  /**
   * 添加文档空间页面
   * @param page 页面信息
   */
  @Post('pages')
  @Log({ title: '文档空间', operType: OperType.INSERT })
  @RequirePermissions('doc:space:update')
  async addPage(@Body() page: CreateDocSpacePageDto): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.addPage(page, this.securityContext.getUserName()))
  }

  /**
   * 更新文档空间页面
   * @param pageId 页面ID
   * @param page 页面信息
   */
  @Put('pages/:pageId')
  @Log({ title: '文档空间', operType: OperType.UPDATE })
  @RequirePermissions('doc:space:update')
  async updatePage(@Param('pageId') pageId: string, @Body() page: UpdateDocSpacePageDto): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.updatePage(pageId, page, this.securityContext.getUserName()))
  }

  /**
   * 移动文档空间页面
   * @param pageId 页面ID
   * @param page 目标位置
   */
  @Put('pages/:pageId/move')
  @Log({ title: '文档空间', operType: OperType.UPDATE })
  @RequirePermissions('doc:space:update')
  async movePage(@Param('pageId') pageId: string, @Body() page: MoveDocSpacePageDto): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.movePage(pageId, page))
  }

  /**
   * 删除文档空间页面
   * @param pageId 页面ID
   */
  @Delete('pages/:pageId')
  @Log({ title: '文档空间', operType: OperType.DELETE })
  @RequirePermissions('doc:space:update')
  async deletePage(@Param('pageId') pageId: string): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.deletePage(pageId))
  }

  /**
   * 文档空间页面详情
   * @param pageId 页面ID
   * @returns 页面详情
   */
  @Get('pages/:pageId')
  @RequirePermissions('doc:space:list')
  async pageInfo(@Param('pageId') pageId: string): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.pageInfo(pageId))
  }

  /**
   * 关闭文档空间分享
   * @param shareId 分享ID
   */
  @Put('shares/:shareId/close')
  @Log({ title: '文档空间', operType: OperType.UPDATE })
  @RequirePermissions('doc:space:share')
  async closeShare(@Param('shareId') shareId: string): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.updateShareStatus(shareId, BaseStatusEnum.DISABLE))
  }

  /**
   * 重新开启文档空间分享
   * @param shareId 分享ID
   */
  @Put('shares/:shareId/open')
  @Log({ title: '文档空间', operType: OperType.UPDATE })
  @RequirePermissions('doc:space:share')
  async openShare(@Param('shareId') shareId: string): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.updateShareStatus(shareId, BaseStatusEnum.NORMAL))
  }

  /**
   * 更新文档空间
   * @param spaceId 空间ID
   * @param space 空间信息
   */
  @Put(':spaceId')
  @Log({ title: '文档空间', operType: OperType.UPDATE })
  @RequirePermissions('doc:space:update')
  async update(@Param('spaceId') spaceId: string, @Body() space: UpdateDocSpaceDto): Promise<AjaxResult> {
    space.updateBy = this.securityContext.getUserName()
    return AjaxResult.success(await this.spaceService.update(spaceId, space))
  }

  /**
   * 删除文档空间
   * @param spaceIds 空间ID
   */
  @Delete(':spaceIds')
  @Log({ title: '文档空间', operType: OperType.DELETE })
  @RequirePermissions('doc:space:delete')
  async delete(@Param('spaceIds', new ParseArrayPipe({ items: String })) spaceIds: string[]): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.delete(spaceIds))
  }

  /**
   * 文档空间详情
   * @param spaceId 空间ID
   * @returns 空间详情
   */
  @Get(':spaceId')
  @RequirePermissions('doc:space:list')
  async info(@Param('spaceId') spaceId: string): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.info(spaceId))
  }

  /**
   * 文档空间页面树
   * @param spaceId 空间ID
   * @returns 页面节点
   */
  @Get(':spaceId/pages')
  @RequirePermissions('doc:space:list')
  async pages(@Param('spaceId') spaceId: string): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.pages(spaceId))
  }

  /**
   * 文档空间分享列表
   * @param spaceId 空间ID
   * @returns 分享列表
   */
  @Get(':spaceId/shares')
  @RequirePermissions('doc:space:share')
  async listShares(@Param('spaceId') spaceId: string): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.listShares(spaceId))
  }

  /**
   * 创建文档空间分享
   * @param spaceId 空间ID
   * @param share 分享信息
   * @returns 分享记录
   */
  @Post(':spaceId/shares')
  @Log({ title: '文档空间', operType: OperType.INSERT })
  @RequirePermissions('doc:space:share')
  async createShare(@Param('spaceId') spaceId: string, @Body() share: CreateDocSpaceShareDto): Promise<AjaxResult> {
    return AjaxResult.success(await this.spaceService.createShare(spaceId, share, this.securityContext.getUserName()))
  }
}
