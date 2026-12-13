import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common'
import { AjaxResult, PaginateDto } from '@vivy-common/core'
import { Log, OperType } from '@vivy-common/logger'
import { RequirePermissions } from '@vivy-common/security'
import { AddKnowledgeDocumentDto, ListKnowledgeDocumentDto, SearchKnowledgeDto } from './dto/knowledge.dto.js'
import { KnowledgeService } from './knowledge.service.js'

@Controller('ai/knowledge')
export class KnowledgeController {
  constructor(private knowledgeService: KnowledgeService) {}

  /** 文档列表 */
  @Get('documents')
  @RequirePermissions('ai:knowledge:list')
  async list(@Query() query: ListKnowledgeDocumentDto) {
    return AjaxResult.success(await this.knowledgeService.list(query))
  }

  /** 保存文档 */
  @Post('documents')
  @RequirePermissions('ai:knowledge:add')
  @Log({ title: 'AI知识库文档', operType: OperType.INSERT, isSaveRequestData: false, isSaveResponseData: false })
  async add(@Body() data: AddKnowledgeDocumentDto) {
    return AjaxResult.success(await this.knowledgeService.add(data))
  }

  /** 文档原文 */
  @Get('documents/:id')
  @RequirePermissions('ai:knowledge:query')
  async info(@Param('id', ParseUUIDPipe) id: string) {
    return AjaxResult.success(await this.knowledgeService.info(id))
  }

  /** 删除文档 */
  @Delete('documents/:id')
  @RequirePermissions('ai:knowledge:delete')
  @Log({ title: 'AI知识库文档', operType: OperType.DELETE, isSaveRequestData: false, isSaveResponseData: false })
  async delete(@Param('id', ParseUUIDPipe) id: string) {
    await this.knowledgeService.delete(id)
    return AjaxResult.success()
  }

  /** 重新建立文档索引 */
  @Post('documents/:id/reindex')
  @RequirePermissions('ai:knowledge:update')
  @Log({ title: 'AI知识库索引', operType: OperType.UPDATE, isSaveRequestData: false, isSaveResponseData: false })
  async reindex(@Param('id', ParseUUIDPipe) id: string) {
    await this.knowledgeService.reindex(id)
    return AjaxResult.success()
  }

  /** 按原文顺序查看分片 */
  @Get('documents/:id/chunks')
  @RequirePermissions('ai:knowledge:query')
  async chunks(@Param('id', ParseUUIDPipe) id: string, @Query() query: PaginateDto) {
    return AjaxResult.success(await this.knowledgeService.chunks(id, query))
  }

  /** 检索全部文档 */
  @Post('search')
  @RequirePermissions('ai:knowledge:use')
  async search(@Body() data: SearchKnowledgeDto) {
    return AjaxResult.success(await this.knowledgeService.search(data.query))
  }
}
