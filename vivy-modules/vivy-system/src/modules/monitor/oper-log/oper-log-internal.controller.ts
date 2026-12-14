import { Body, Controller, Post } from '@nestjs/common'
import { AjaxResult } from '@vivy/core'
import { CreateOperLogDto } from './dto/oper-log.dto.js'
import { OperLogService } from './oper-log.service.js'

/**
 * 内部操作日志接口
 *
 * 仅供内部服务回写操作日志，沿用调用方透传的登录令牌做认证；
 * `/api/internal/` 已在网关层屏蔽外网访问。
 */
@Controller('internal/oper-log')
export class OperLogInternalController {
  constructor(private operLogService: OperLogService) {}

  /** 保存内部服务提交的操作日志 */
  @Post()
  async add(@Body() data: CreateOperLogDto) {
    await this.operLogService.add(data)
    return AjaxResult.success()
  }
}
