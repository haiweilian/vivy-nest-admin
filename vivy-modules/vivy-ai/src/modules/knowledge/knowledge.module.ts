import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AiKnowledgeChunk } from './entities/ai-knowledge-chunk.entity.js'
import { AiKnowledgeDocument } from './entities/ai-knowledge-document.entity.js'
import { KnowledgeEmbeddingService } from './knowledge-embedding.service.js'
import { KnowledgeIndexService } from './knowledge-index.service.js'
import { KnowledgeVectorService } from './knowledge-vector.service.js'
import { KnowledgeController } from './knowledge.controller.js'
import { KnowledgeService } from './knowledge.service.js'

@Module({
  imports: [TypeOrmModule.forFeature([AiKnowledgeDocument, AiKnowledgeChunk])],
  controllers: [KnowledgeController],
  providers: [KnowledgeService, KnowledgeEmbeddingService, KnowledgeIndexService, KnowledgeVectorService],
  exports: [KnowledgeService, KnowledgeEmbeddingService],
})
export class KnowledgeModule {}
