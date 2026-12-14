import { Injectable } from '@nestjs/common'
import { OperLogApi } from '@vivy/api'
import { LogInterceptor } from '@vivy/logger'

/**
 * 操作日志记录拦截器
 * 将 AI 服务的操作日志转交系统服务保存
 */
@Injectable()
export class AiLogInterceptor extends LogInterceptor {
  constructor(operLogApi: OperLogApi) {
    super(operLogApi)
  }
}
