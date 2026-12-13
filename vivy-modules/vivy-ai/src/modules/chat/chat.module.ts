import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { KnowledgeModule } from '../knowledge/knowledge.module.js'
import { ModelModule } from '../model/model.module.js'
import { ChatCheckpointService } from './chat-checkpoint.service.js'
import { ChatStreamService } from './chat-stream.service.js'
import { ChatToolsService } from './chat-tools.service.js'
import { ChatController } from './chat.controller.js'
import { ChatService } from './chat.service.js'
import { AiChatMessage } from './entities/ai-chat-message.entity.js'
import { AiChatRun } from './entities/ai-chat-run.entity.js'
import { AiChatSession } from './entities/ai-chat-session.entity.js'

@Module({
  imports: [ModelModule, KnowledgeModule, TypeOrmModule.forFeature([AiChatSession, AiChatMessage, AiChatRun])],
  controllers: [ChatController],
  providers: [ChatService, ChatStreamService, ChatCheckpointService, ChatToolsService],
})
export class ChatModule {}
