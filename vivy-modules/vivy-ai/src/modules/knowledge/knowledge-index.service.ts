import { randomUUID } from 'node:crypto'
import { Injectable, Logger } from '@nestjs/common'
import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { AiKnowledgeChunk } from './entities/ai-knowledge-chunk.entity.js'
import { AiKnowledgeDocument } from './entities/ai-knowledge-document.entity.js'
import { KnowledgeEmbeddingService } from './knowledge-embedding.service.js'
import { KnowledgeVectorService } from './knowledge-vector.service.js'
import { splitMarkdown } from './split-markdown.js'

/** 后台建立文档索引 */
@Injectable()
export class KnowledgeIndexService implements OnApplicationBootstrap, OnModuleDestroy {
  private logger = new Logger(KnowledgeIndexService.name)
  private timer?: ReturnType<typeof setInterval>
  private active?: Promise<void>

  constructor(
    private db: DataSource,
    private embedding: KnowledgeEmbeddingService,
    private vectors: KnowledgeVectorService
  ) {}

  onApplicationBootstrap() {
    if (!this.vectors.configured) return
    this.timer = setInterval(() => {
      if (this.active) return
      this.active = this.processNext()
        .catch((error: Error) => this.logger.warn(error.message))
        .finally(() => {
          this.active = undefined
        })
    }, 3000)
    this.timer.unref()
  }

  async onModuleDestroy() {
    clearInterval(this.timer)
    await this.active
  }

  /** 行锁让多个实例跳过其他实例正在处理的文档，进程重启后继续领取待索引项 */
  async processNext() {
    await this.db.transaction(async (manager) => {
      const document = await manager
        .getRepository(AiKnowledgeDocument)
        .createQueryBuilder('doc')
        .addSelect('doc.content')
        .where({ status: 'pending' })
        .orderBy('doc.updateTime', 'ASC')
        .addOrderBy('doc.id', 'ASC')
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .getOne()
      if (!document) return
      const chunks = splitMarkdown(document.content).map((chunk, ordinal) => ({
        ...chunk,
        ordinal,
        documentId: document.id,
        id: randomUUID(),
      }))
      try {
        await this.index(document, chunks)
      } catch (error) {
        this.logger.warn({ documentId: document.id, reason: error instanceof Error ? error.message : '索引失败' })
        await manager.update(AiKnowledgeDocument, document.id, { status: 'failed' })
        return
      }
      await manager.delete(AiKnowledgeChunk, { documentId: document.id })
      for (let offset = 0; offset < chunks.length; offset += 500) {
        await manager.insert(AiKnowledgeChunk, chunks.slice(offset, offset + 500))
      }
      await manager.update(AiKnowledgeDocument, document.id, { status: 'ready' })
    })
  }

  /** 分批生成并写入向量，限制长文档的内存占用 */
  private async index(document: AiKnowledgeDocument, chunks: AiKnowledgeChunk[]) {
    const { id: documentId } = document
    if (!chunks.length) throw new Error('缺少文档片段')
    await this.vectors.remove(documentId)
    for (let offset = 0; offset < chunks.length; offset += 32) {
      const batch = chunks.slice(offset, offset + 32)
      const texts = batch.map(({ heading, content }) => `${(heading || document.title).slice(-80)}\n${content}`)
      const embeddings = await this.embedding.embedTexts(texts)
      await this.vectors.upsert(documentId, batch, embeddings)
    }
  }
}
