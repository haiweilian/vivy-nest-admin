import { Global, Module } from '@nestjs/common'
import { APP_INTERCEPTOR } from '@nestjs/core'
import { ApiModule } from '@vivy/api'
import { AiLogInterceptor } from './interceptors/log.interceptor.js'

@Global()
@Module({
  imports: [ApiModule],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: AiLogInterceptor,
    },
  ],
})
export class BaseModule {}
