import { Injectable } from '@nestjs/common'
import { QdrantClient } from '@qdrant/js-client-rest'
import type { QdrantClientParams } from '@qdrant/js-client-rest'
import { ConfigService } from '@vivy-common/config'

const COLLECTION = 'ai_knowledge_bge_large_zh_v15'

/** Qdrant 保存片段向量，原文保存在 PostgreSQL */
@Injectable()
export class KnowledgeVectorService {
  private readonly client?: QdrantClient
  protected readonly collection: string = COLLECTION
  private ready?: Promise<void>

  constructor(config: ConfigService) {
    const options = config.get<QdrantClientParams>('qdrant.defalut')
    if (options) this.client = new QdrantClient({ ...options, timeout: 25_000 })
  }

  get configured() {
    return Boolean(this.client)
  }

  private async getClient() {
    if (!this.client) throw new Error('知识库检索服务未配置')
    this.ready ??= this.initialize(this.client).catch((error: unknown) => {
      this.ready = undefined
      throw error
    })
    await this.ready
    return this.client
  }

  /** 首次访问时创建集合，并检查模型维度和距离算法 */
  private async initialize(client: QdrantClient) {
    const { exists } = await client.collectionExists(this.collection)
    if (!exists) {
      try {
        await client.createCollection(this.collection, { vectors: { size: 1024, distance: 'Cosine' } })
      } catch (error) {
        if (!(await client.collectionExists(this.collection)).exists) throw error
      }
    }
    const { config } = await client.getCollection(this.collection)
    const vectors = config.params.vectors
    if (vectors?.size !== 1024 || vectors.distance !== 'Cosine') throw new Error('知识库向量集合配置不匹配')
  }

  /** 批量写入同一文档的片段向量 */
  async upsert(documentId: string, chunks: { id: string }[], vectors: number[][]) {
    const client = await this.getClient()
    await client.upsert(this.collection, {
      wait: true,
      points: chunks.map(({ id }, index) => ({ id, vector: vectors[index], payload: { documentId } })),
    })
  }

  /** 清除文档的全部向量 */
  async remove(documentId: string) {
    const client = await this.getClient()
    await client.delete(this.collection, {
      wait: true,
      filter: { must: [{ key: 'documentId', match: { value: documentId } }] },
    })
  }

  /** 按相似度召回片段 */
  async query(vector: number[]) {
    const client = await this.getClient()
    const { points } = await client.query(this.collection, { query: vector, score_threshold: 0.35, limit: 24 })
    return points.map(({ id, score }) => ({ id: String(id), score }))
  }
}
