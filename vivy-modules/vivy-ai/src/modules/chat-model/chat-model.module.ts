import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { ChatModelConnectionService } from './chat-model-connection.service.js'
import { ChatModelController } from './chat-model.controller.js'
import { ChatModelService } from './chat-model.service.js'
import { AiChatModel } from './entities/ai-chat-model.entity.js'

/**
 * 智能体模型模块
 */
@Module({
  imports: [TypeOrmModule.forFeature([AiChatModel])],
  controllers: [ChatModelController],
  providers: [ChatModelService, ChatModelConnectionService],
  exports: [ChatModelService],
})
export class ChatModelModule {}
