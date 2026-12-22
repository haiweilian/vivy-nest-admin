import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AiChatRun } from '../chat/entities/ai-chat-run.entity.js'
import { AiChatSession } from '../chat/entities/ai-chat-session.entity.js'
import { AiChatModel } from '../chat-model/entities/ai-chat-model.entity.js'
import { ChatStatisticsController } from './chat-statistics.controller.js'
import { ChatStatisticsService } from './chat-statistics.service.js'

/**
 * 智能体统计模块
 */
@Module({
  imports: [TypeOrmModule.forFeature([AiChatSession, AiChatRun, AiChatModel])],
  controllers: [ChatStatisticsController],
  providers: [ChatStatisticsService],
})
export class ChatStatisticsModule {}
