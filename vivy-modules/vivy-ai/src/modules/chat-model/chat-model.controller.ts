import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { AjaxResult, SecurityContext } from '@vivy/core'
import { Log, OperType } from '@vivy/logger'
import { RequirePermissions } from '@vivy/security'
import { ChatModelService } from './chat-model.service.js'
import { ChatModelTestMode } from './chat-model.types.js'
import {
  CreateChatModelDto,
  ListChatModelDto,
  TestChatModelDto,
  UpdateChatModelDto,
  UpdateChatModelStatusDto,
} from './dto/chat-model.dto.js'

@Controller('ai/chat-models')
export class ChatModelController {
  constructor(
    private readonly modelService: ChatModelService,
    private readonly securityContext: SecurityContext
  ) {}

  /**
   * 模型列表
   * @param query 查询条件
   * @returns 脱敏的模型分页
   */
  @Get()
  @RequirePermissions('ai:chat-model:list')
  async list(@Query() query: ListChatModelDto): Promise<AjaxResult> {
    return AjaxResult.success(await this.modelService.list(query))
  }

  /**
   * 模型详情
   * @param id 模型ID
   * @returns 脱敏的模型配置
   */
  @Get(':id')
  @RequirePermissions('ai:chat-model:query')
  async info(@Param('id') id: string): Promise<AjaxResult> {
    return AjaxResult.success(await this.modelService.info(id))
  }

  /**
   * 添加模型
   * @param data 模型连接配置
   * @returns 新增模型ID
   */
  @Post()
  @Log({ title: '智能体模型', operType: OperType.INSERT, isSaveRequestData: false })
  @RequirePermissions('ai:chat-model:add')
  async add(@Body() data: CreateChatModelDto): Promise<AjaxResult> {
    data.createBy = this.securityContext.getUserName()
    return AjaxResult.success(await this.modelService.add(data))
  }

  /**
   * 更新模型
   * @param id 模型ID
   * @param data 需要更新的配置，省略密钥时保留原凭据
   */
  @Put(':id')
  @Log({ title: '智能体模型', operType: OperType.UPDATE, isSaveRequestData: false })
  @RequirePermissions('ai:chat-model:update')
  async update(@Param('id') id: string, @Body() data: UpdateChatModelDto): Promise<AjaxResult> {
    data.updateBy = this.securityContext.getUserName()
    await this.modelService.update(id, data)
    return AjaxResult.success()
  }

  /**
   * 更新模型状态
   * @param id 模型ID
   * @param data 启停状态
   */
  @Put(':id/status')
  @Log({ title: '智能体模型状态', operType: OperType.UPDATE, isSaveRequestData: false })
  @RequirePermissions('ai:chat-model:update')
  async status(@Param('id') id: string, @Body() data: UpdateChatModelStatusDto): Promise<AjaxResult> {
    await this.modelService.update(id, { status: data.status, updateBy: this.securityContext.getUserName() })
    return AjaxResult.success()
  }

  /**
   * 删除模型配置
   * @param id 模型ID
   */
  @Delete(':id')
  @Log({ title: '智能体模型', operType: OperType.DELETE, isSaveRequestData: false })
  @RequirePermissions('ai:chat-model:delete')
  async delete(@Param('id') id: string): Promise<AjaxResult> {
    await this.modelService.delete(id)
    return AjaxResult.success()
  }

  /**
   * 测试已保存的模型连接
   * @param id 模型ID
   * @param data 流式文本或工具调用测试参数
   * @returns 耗时、用量和脱敏的测试结果
   */
  @Post(':id/test')
  @Log({ title: '智能体模型连接测试', operType: OperType.OTHER, isSaveRequestData: false, isSaveResponseData: false })
  @RequirePermissions('ai:chat-model:test')
  async test(@Param('id') id: string, @Body() data: TestChatModelDto): Promise<AjaxResult> {
    return AjaxResult.success(await this.modelService.test(id, data?.mode ?? ChatModelTestMode.CHAT))
  }
}
