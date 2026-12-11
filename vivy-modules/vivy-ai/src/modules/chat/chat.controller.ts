import { Body, Controller, Delete, Get, Param, Post, Put, Query, Res } from '@nestjs/common'
import { AjaxResult, SecurityContext } from '@vivy-common/core'
import { Log, OperType } from '@vivy-common/logger'
import { RequirePermissions } from '@vivy-common/security'
import type { Response } from 'express'
import { ChatStreamService } from './chat-stream.service.js'
import { ChatService } from './chat.service.js'
import { ChatRunValidationPipe, ListChatSessionDto, UpdateChatSessionDto } from './dto/chat.dto.js'
import type { ChatRunDto } from './dto/chat.dto.js'

/** AI聊天，所有入口使用系统签发的登录态与会话属主校验 */
@Controller('ai/chat')
export class ChatController {
  constructor(
    private chatService: ChatService,
    private streamService: ChatStreamService,
    private securityContext: SecurityContext
  ) {}

  private userId() {
    return String(this.securityContext.getUserId())
  }

  /** 启用模型目录 */
  @Get('models')
  @RequirePermissions('ai:chat:use')
  async models() {
    return AjaxResult.success(await this.chatService.models())
  }

  /** 个人会话列表 */
  @Get('sessions')
  @RequirePermissions('ai:chat:use')
  async list(@Query() query: ListChatSessionDto) {
    return AjaxResult.success(await this.chatService.list(this.userId(), query))
  }

  /** 新建会话 */
  @Post('sessions')
  @RequirePermissions('ai:chat:use')
  @Log({ title: 'AI聊天会话', operType: OperType.INSERT, isSaveRequestData: false, isSaveResponseData: false })
  async add() {
    return AjaxResult.success(await this.chatService.add(this.userId()))
  }

  /** 会话重命名 */
  @Put('sessions/:id')
  @RequirePermissions('ai:chat:use')
  @Log({ title: 'AI聊天会话', operType: OperType.UPDATE, isSaveRequestData: false, isSaveResponseData: false })
  async update(@Param('id') id: string, @Body() data: UpdateChatSessionDto) {
    return AjaxResult.success(await this.chatService.update(this.userId(), id, data))
  }

  /** 软删除会话 */
  @Delete('sessions/:id')
  @RequirePermissions('ai:chat:use')
  @Log({ title: 'AI聊天会话', operType: OperType.DELETE, isSaveRequestData: false, isSaveResponseData: false })
  async delete(@Param('id') id: string) {
    await this.chatService.delete(this.userId(), id)
    return AjaxResult.success()
  }

  /** 历史消息及最新运行快照 */
  @Get('sessions/:id/messages')
  @RequirePermissions('ai:chat:use')
  async messages(@Param('id') id: string) {
    return AjaxResult.success(await this.chatService.history(this.userId(), id))
  }

  /** 统一的 SSE 入口。每个 action 已经过对应的 DTO 校验。 */
  @Post('sessions/:id/runs')
  @RequirePermissions('ai:chat:use')
  async run(@Param('id') id: string, @Body(ChatRunValidationPipe) data: ChatRunDto, @Res() response: Response) {
    const userId = this.userId()

    switch (data.action) {
      case 'send':
      case 'retry': {
        const prepared = await this.chatService.prepare(userId, id, data)
        if ('existingRunId' in prepared) return this.streamService.subscribe(prepared.existingRunId, response)
        return this.streamService.send(prepared, response)
      }
      case 'resume':
        await this.chatService.resume(userId, id, data.runId)
        return this.streamService.subscribe(data.runId, response)
      case 'approval':
      case 'question': {
        const prepared = await this.chatService.interaction(userId, id, data)
        return this.streamService.send(prepared, response)
      }
    }
  }

  /** 停止当前运行，继续接收服务端最终快照 */
  @Post('sessions/:id/runs/:runId/cancel')
  @RequirePermissions('ai:chat:use')
  async cancel(@Param('id') id: string, @Param('runId') runId: string) {
    const run = await this.chatService.cancel(this.userId(), id, runId)
    this.streamService.cancel(runId)
    return AjaxResult.success(run)
  }
}
