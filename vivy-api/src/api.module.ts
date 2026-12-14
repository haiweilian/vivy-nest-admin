import { HttpModule } from '@nestjs/axios'
import { Global, Module } from '@nestjs/common'
import { OperLogApi } from './system/oper-log.api.js'

/**
 * 内部接口客户端模块
 *
 * 全局注册，应用 import 一次即可注入任意客户端，不按需注册。
 */
@Global()
@Module({
  imports: [HttpModule.register({ timeout: 15000, maxRedirects: 0 })],
  providers: [OperLogApi],
  exports: [OperLogApi],
})
export class ApiModule {}
