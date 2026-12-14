import { Injectable } from '@nestjs/common'
import type { OperLogDto } from '@vivy/logger'
import { RemoteService } from '../remote.service.js'

/** 系统服务内部接口 */
@Injectable()
export class OperLogApi extends RemoteService {
  /** 将操作日志写入系统服务 */
  add(data: OperLogDto) {
    return this.post<void>('vivy-system', '/internal/oper-log', data)
  }
}
