import { Body, Controller, Delete, Get, Param, Post, Put, Query, Res } from '@nestjs/common'
import { AjaxResult, SecurityContext } from '@vivy-common/core'
import { Log, OperType } from '@vivy-common/logger'
import { RequirePermissions } from '@vivy-common/security'
import type { Response } from 'express'
import { ChatStreamService } from './chat-stream.service.js'
import { ChatService } from './chat.service.js'
import {
  CreateChatRunDto,
  ListChatSessionDto,
  RespondChatRunDto,
  RetryChatRunDto,
  UpdateChatSessionDto,
} from './dto/chat.dto.js'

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

  /** 发送并执行 */
  @Post('sessions/:id/runs')
  @RequirePermissions('ai:chat:use')
  async send(@Param('id') id: string, @Body() data: CreateChatRunDto, @Res() response: Response) {
    const prepared = await this.chatService.prepare(this.userId(), id, data)
    await this.streamService.send(prepared, response)
  }

  /** 保留旧尝试的重试 */
  @Post('sessions/:id/runs/:runId/retry')
  @RequirePermissions('ai:chat:use')
  async retry(
    @Param('id') id: string,
    @Param('runId') runId: string,
    @Body() data: RetryChatRunDto,
    @Res() response: Response
  ) {
    const prepared = await this.chatService.prepare(this.userId(), id, data, runId)
    await this.streamService.send(prepared, response)
  }

  /** 停止当前运行，继续接收服务端最终快照 */
  @Post('sessions/:id/runs/:runId/cancel')
  @RequirePermissions('ai:chat:use')
  async cancel(@Param('id') id: string, @Param('runId') runId: string) {
    const run = await this.chatService.cancel(this.userId(), id, runId)
    this.streamService.cancel(runId)
    return AjaxResult.success(run)
  }

  /** 接上已有运行，先补快照再接增量；中断或已结束时回放快照 */
  @Post('sessions/:id/runs/:runId/resume')
  @RequirePermissions('ai:chat:use')
  async resume(@Param('id') id: string, @Param('runId') runId: string, @Res() response: Response) {
    await this.chatService.resume(this.userId(), id, runId)
    await this.streamService.subscribe(runId, response)
  }

  /** 提交用户反馈，从同一运行的中断现场继续执行 */
  @Post('sessions/:id/runs/:runId/respond')
  @RequirePermissions('ai:chat:use')
  async respond(
    @Param('id') id: string,
    @Param('runId') runId: string,
    @Body() data: RespondChatRunDto,
    @Res() response: Response
  ) {
    const prepared = await this.chatService.respond(this.userId(), id, runId, data)
    await this.streamService.send(prepared, response)
  }
}
