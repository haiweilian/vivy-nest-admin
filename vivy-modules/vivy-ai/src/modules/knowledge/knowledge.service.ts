import { randomUUID } from 'node:crypto'
import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { PaginateDto } from '@vivy-common/core'
import { ServiceException } from '@vivy-common/core'
import { paginate } from 'nestjs-typeorm-paginate'
import { In, Repository } from 'typeorm'
import type { AddKnowledgeDocumentDto, ListKnowledgeDocumentDto } from './dto/knowledge.dto.js'
import { AiKnowledgeChunk } from './entities/ai-knowledge-chunk.entity.js'
import { AiKnowledgeDocument } from './entities/ai-knowledge-document.entity.js'
import { KnowledgeEmbeddingService } from './knowledge-embedding.service.js'
import { KnowledgeVectorService } from './knowledge-vector.service.js'

@Injectable()
export class KnowledgeService {
  private logger = new Logger(KnowledgeService.name)

  constructor(
    @InjectRepository(AiKnowledgeDocument) private documentRepository: Repository<AiKnowledgeDocument>,
    @InjectRepository(AiKnowledgeChunk) private chunkRepository: Repository<AiKnowledgeChunk>,
    private embedding: KnowledgeEmbeddingService,
    private vectors: KnowledgeVectorService
  ) {}

  /** 按标题分页查询所有文档 */
  async list(query: ListKnowledgeDocumentDto) {
    const builder = this.documentRepository
      .createQueryBuilder('document')
      .orderBy('document.createTime', 'DESC')
      .addOrderBy('document.id', 'DESC')
    if (query.search) builder.andWhere('document.title ILIKE :search', { search: `%${query.search}%` })
    return paginate(builder, { page: query.page, limit: query.limit })
  }

  /** 保存原文并等待后台建立索引 */
  async add(data: AddKnowledgeDocumentDto) {
    const id = randomUUID()
    await this.documentRepository.manager.transaction(async (manager) => {
      if (data.parentId) {
        const parent = await manager.findOne(AiKnowledgeDocument, {
          where: { id: data.parentId },
          lock: { mode: 'pessimistic_read' },
        })
        if (!parent) throw new ServiceException('父文档不存在')
      }
      await manager.insert(AiKnowledgeDocument, {
        id,
        parentId: data.parentId,
        title: data.title.trim(),
        content: data.content,
      })
    })
    return { id }
  }

  /** 查看原文 */
  async info(id: string) {
    const document = await this.documentRepository
      .createQueryBuilder('document')
      .addSelect('document.content')
      .where({ id })
      .getOne()
    if (!document) throw new ServiceException('文档不存在')
    return document
  }

  /** 按原文顺序分页查询分片 */
  async chunks(documentId: string, query: PaginateDto) {
    const builder = this.chunkRepository
      .createQueryBuilder('chunk')
      .where({ documentId })
      .orderBy('chunk.ordinal', 'ASC')
    return paginate(builder, { page: query.page, limit: query.limit })
  }

  /** 删除文档、分片和向量，将直接子文档移至顶层 */
  async delete(id: string) {
    await this.documentRepository.manager.transaction(async (manager) => {
      const document = await manager.findOne(AiKnowledgeDocument, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      })
      if (!document) throw new ServiceException('文档不存在')
      try {
        await this.vectors.remove(id)
      } catch (error) {
        this.logger.warn(error instanceof Error ? error.message : '删除文档向量失败')
        throw new ServiceException('删除文档向量失败，请重试')
      }
      await manager.delete(AiKnowledgeChunk, { documentId: id })
      await manager.update(AiKnowledgeDocument, { parentId: id }, { parentId: null })
      await manager.delete(AiKnowledgeDocument, id)
    })
  }

  /** 重试失败的索引或重建已完成的索引 */
  async reindex(id: string) {
    const result = await this.documentRepository.update({ id, status: In(['failed', 'ready']) }, { status: 'pending' })
    if (!result.affected) throw new ServiceException('文档不存在或正在建立索引')
  }

  /** 存在可检索文档时向 Agent 提供工具 */
  async canSearch() {
    if (!this.vectors.configured) return false
    try {
      return await this.documentRepository.existsBy({ status: 'ready' })
    } catch (error) {
      this.logger.warn(error instanceof Error ? error.name : '知识库不可用')
      return false
    }
  }

  /** 按相似度返回已完成索引的文档片段 */
  async search(query: string, signal?: AbortSignal) {
    if (!this.vectors.configured) throw new ServiceException('知识库检索服务未配置')
    try {
      signal?.throwIfAborted()
      const vector = await this.embedding.embedQuery(query)
      signal?.throwIfAborted()
      const hits = await this.vectors.query(vector)
      signal?.throwIfAborted()
      if (!hits.length) return []

      const rows = await this.chunkRepository
        .createQueryBuilder('chunk')
        .innerJoin(AiKnowledgeDocument, 'doc', 'doc.id = chunk.documentId')
        .select('chunk.id', 'id')
        .addSelect('chunk.heading', 'heading')
        .addSelect('chunk.content', 'content')
        .addSelect('doc.id', 'documentId')
        .addSelect('doc.title', 'title')
        .where({ id: In(hits.map((hit) => hit.id)) })
        .andWhere('doc.status = :status', { status: 'ready' })
        .getRawMany<{
          id: string
          heading: string | null
          content: string
          documentId: string
          title: string
        }>()

      const byId = new Map(rows.map((row) => [row.id, row]))
      return hits
        .flatMap(({ id, score }) => {
          const row = byId.get(id)
          if (!row) return []
          return [{ ...row, score }]
        })
        .slice(0, 6)
    } catch (error) {
      signal?.throwIfAborted()
      this.logger.warn(error instanceof Error ? error.name : '知识库检索失败')
      throw new ServiceException('知识库检索暂不可用')
    }
  }
}
