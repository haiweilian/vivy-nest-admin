import { resolve } from 'path'
import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import type { TypeOrmModuleOptions } from '@nestjs/typeorm'
import { RedisModule } from '@nestjs-modules/ioredis'
import type { RedisModuleOptions } from '@nestjs-modules/ioredis'
import { ConfigModule, ConfigService } from '@vivy/config'
import { CoreModule } from '@vivy/core'
import { LoggerModule, TypeORMLogger } from '@vivy/logger'
import type { LoggerOptions } from '@vivy/logger'
import { SecurityModule } from '@vivy/security'
import type { SecurityOptions } from '@vivy/security'

import { AppController } from './app.controller.js'
import { AppService } from './app.service.js'
import { BaseModule } from './base/base.module.js'
import { ChatModule } from './modules/chat/chat.module.js'
import { ChatModelModule } from './modules/chat-model/chat-model.module.js'
import { ChatStatisticsModule } from './modules/chat-statistics/chat-statistics.module.js'
import { KnowledgeModule } from './modules/knowledge/knowledge.module.js'

@Module({
  imports: [
    // plugin
    ConfigModule.forRoot({
      cwd: resolve(import.meta.dirname, 'config'),
    }),
    RedisModule.forRootAsync({
      useFactory(config: ConfigService) {
        return {
          type: 'single',
          options: config.get<RedisModuleOptions['options']>('redis.defalut'),
        }
      },
      inject: [ConfigService],
    }),
    TypeOrmModule.forRootAsync({
      useFactory(config: ConfigService) {
        return {
          ...config.get<TypeOrmModuleOptions>('datasource.defalut'),
          logger: new TypeORMLogger(config.get<LoggerOptions>('logger')),
          // typeorm 1.x 默认对 where 中的 undefined 抛错，这里保持 0.3 的「跳过」语义
          invalidWhereValuesBehavior: { undefined: 'ignore' },
        }
      },
      inject: [ConfigService],
    }),

    // common
    BaseModule,
    CoreModule.forRoot(),
    LoggerModule.forRootAsync({
      useFactory(config: ConfigService) {
        return config.get<LoggerOptions>('logger')
      },
      inject: [ConfigService],
    }),
    SecurityModule.forRootAsync({
      useFactory(config: ConfigService) {
        return config.get<SecurityOptions>('security')
      },
      inject: [ConfigService],
    }),

    // modules
    ChatModule,
    ChatModelModule,
    ChatStatisticsModule,
    KnowledgeModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
