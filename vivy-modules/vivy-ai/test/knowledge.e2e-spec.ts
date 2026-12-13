import { randomUUID } from 'node:crypto'
import { Global, Module } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import { TypeOrmModule } from '@nestjs/typeorm'
import { QdrantClient } from '@qdrant/js-client-rest'
import { ConfigService } from '@vivy-common/config'
import { SecurityContext } from '@vivy-common/core'
import { ServiceExceptionFilter } from '@vivy-common/core/lib/exceptions-filters/service.filter.js'
import { ValidationPipe } from '@vivy-common/core/lib/pipes/validation.pipe.js'
import { AuthService } from '@vivy-common/security'
import { RequireAuthGuard } from '@vivy-common/security/lib/guards/require-auth.guard.js'
import request from 'supertest'
import { DataSource } from 'typeorm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AiKnowledgeChunk } from '../src/modules/knowledge/entities/ai-knowledge-chunk.entity.js'
import { AiKnowledgeDocument } from '../src/modules/knowledge/entities/ai-knowledge-document.entity.js'
import { KnowledgeEmbeddingService } from '../src/modules/knowledge/knowledge-embedding.service.js'
import { KnowledgeIndexService } from '../src/modules/knowledge/knowledge-index.service.js'
import { KnowledgeVectorService } from '../src/modules/knowledge/knowledge-vector.service.js'
import { KnowledgeModule } from '../src/modules/knowledge/knowledge.module.js'
import { KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'
import { testConfig } from './config/config.js'

const url = testConfig.postgresUrl
const qdrant = testConfig.qdrantUrl
const schema = `knowledge_${randomUUID().replaceAll('-', '')}`
const config: Record<string, unknown> = {
  'qdrant.defalut': qdrant ? { url: qdrant } : undefined,
}

class TestKnowledgeVectorService extends KnowledgeVectorService {
  protected override readonly collection = schema
}

let userId = '2'
const allPermissions = [
  'ai:knowledge:use',
  'ai:knowledge:list',
  'ai:knowledge:query',
  'ai:knowledge:add',
  'ai:knowledge:update',
  'ai:knowledge:delete',
]
let permissions = allPermissions
const identity = {
  getToken: () => 'fixture',
  getUserId: () => userId,
  getLoginUser: () => ({ userId, roles: ['common'], permissions }),
}

@Global()
@Module({
  providers: [
    AuthService,
    { provide: SecurityContext, useValue: identity },
    { provide: ConfigService, useValue: { get: (key: string) => config[key] } },
  ],
  exports: [ConfigService, SecurityContext, AuthService],
})
class KnowledgeTestContext {}

describe.skipIf(!url)('Shared knowledge documents', () => {
  const path = '/ai/knowledge/documents'
  const content = '  # Handbook\r\n\r\n    Keep indentation.\n\n'
  let app: INestApplication
  let db: DataSource
  let client: QdrantClient | undefined

  beforeAll(async () => {
    if (qdrant) client = new QdrantClient({ url: qdrant })
    const module = await Test.createTestingModule({
      imports: [
        KnowledgeTestContext,
        TypeOrmModule.forRoot({ type: 'postgres', url, schema, autoLoadEntities: true }),
        KnowledgeModule,
      ],
      providers: [{ provide: APP_GUARD, useClass: RequireAuthGuard }],
    })
      .overrideProvider(KnowledgeVectorService)
      .useClass(TestKnowledgeVectorService)
      .compile()
    app = module.createNestApplication()
    app.useLogger(false)
    app.useGlobalPipes(ValidationPipe)
    app.useGlobalFilters(new ServiceExceptionFilter())
    db = module.get(DataSource)
    await db.query(`CREATE SCHEMA "${schema}"`)
    await db.synchronize()
    vi.spyOn(module.get(KnowledgeIndexService), 'onApplicationBootstrap').mockImplementation(() => {})
    if (!qdrant) vi.spyOn(module.get(KnowledgeVectorService), 'remove').mockResolvedValue(undefined)
    await app.init()
  })

  beforeEach(() => {
    userId = '2'
    permissions = allPermissions
  })

  afterEach(async () => {
    await db.getRepository(AiKnowledgeChunk).clear()
    await db.getRepository(AiKnowledgeDocument).clear()
  })

  afterAll(async () => {
    try {
      if (db?.isInitialized) await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
      if (client && (await client.collectionExists(schema)).exists) await client.deleteCollection(schema)
    } finally {
      await app?.close()
    }
  })

  it('denies every document endpoint without the knowledge permission', async () => {
    const http = request(app.getHttpServer())
    const { id } = (await http.post(path).send({ title: 'Shared', content })).body.data
    const detail = `${path}/${id}`
    permissions = ['ai:chat:use']
    expect((await http.get(path)).body.code).toBe(403)
    expect((await http.post(path).send({ title: 'Denied', content })).body.code).toBe(403)
    expect((await http.get(detail)).body.code).toBe(403)
    expect((await http.get(`${detail}/chunks`)).body.code).toBe(403)
    expect((await http.post(`${detail}/reindex`)).body.code).toBe(403)
    expect((await http.post('/ai/knowledge/search').send({ query: 'Shared' })).body.code).toBe(403)
    expect((await http.delete(detail)).body.code).toBe(403)
    expect(await db.getRepository(AiKnowledgeDocument).count()).toBe(1)
  })

  it('allows search without granting management or document access', async () => {
    const http = request(app.getHttpServer())
    const { id } = (await http.post(path).send({ title: 'Shared', content })).body.data
    permissions = ['ai:knowledge:use']
    const search = vi.spyOn(app.get(KnowledgeService), 'search').mockResolvedValueOnce([])
    expect((await http.post('/ai/knowledge/search').send({ query: 'Shared' })).body.code).toBe(200)
    search.mockRestore()
    expect((await http.get(path)).body.code).toBe(403)
    expect((await http.get(`${path}/${id}`)).body.code).toBe(403)
    expect((await http.get(`${path}/${id}/chunks`)).body.code).toBe(403)
    expect((await http.post(path).send({ title: 'Denied', content })).body.code).toBe(403)
    expect((await http.post(`${path}/${id}/reindex`)).body.code).toBe(403)
    expect((await http.delete(`${path}/${id}`)).body.code).toBe(403)
  })

  it('checks list, preview and write permissions independently', async () => {
    const http = request(app.getHttpServer())
    permissions = ['ai:knowledge:add']
    const { id } = (await http.post(path).send({ title: 'Shared', content })).body.data
    permissions = ['ai:knowledge:list']
    expect((await http.get(path)).body.data.meta.totalItems).toBe(1)
    expect((await http.get(`${path}/${id}`)).body.code).toBe(403)
    expect((await http.get(`${path}/${id}/chunks`)).body.code).toBe(403)
    permissions = ['ai:knowledge:list', 'ai:knowledge:query']
    expect((await http.get(`${path}/${id}`)).body.data.content).toBe(content)
    expect((await http.get(`${path}/${id}/chunks`)).body.code).toBe(200)
    expect((await http.post('/ai/knowledge/search').send({ query: 'Shared' })).body.code).toBe(403)
    expect((await http.post(path).send({ title: 'Denied', content })).body.code).toBe(403)
    expect((await http.post(`${path}/${id}/reindex`)).body.code).toBe(403)
    expect((await http.delete(`${path}/${id}`)).body.code).toBe(403)
    permissions = ['ai:knowledge:delete']
    expect((await http.delete(`${path}/${id}`)).body.code).toBe(200)
  })

  it('shares document content and matching metadata across authorized users', async () => {
    const http = request(app.getHttpServer())
    const result = await http.post(path).send({ title: ' Handbook ', content })
    expect(result.body.code).toBe(200)
    const { id } = result.body.data
    userId = '3'
    const detail = await http.get(`${path}/${id}`)
    expect(detail.body.data).toMatchObject({ id, title: 'Handbook', content, parentId: null })
    const list = await http.get(path).query({ search: 'HANDBOOK', page: 1, limit: 1 })
    expect(list.body.data.meta.totalItems).toBe(1)
    expect(list.body.data.items[0]).toMatchObject({ id, title: 'Handbook' })
    expect(list.body.data.items[0]).not.toHaveProperty('content')
  })

  it('lists parents and children together and detaches children on deletion', async () => {
    const http = request(app.getHttpServer())
    const parentId = (await http.post(path).send({ title: 'Parent', content })).body.data.id
    const child = (await http.post(path).send({ title: 'Child', content, parentId })).body.data.id
    const list = (await http.get(path)).body.data
    expect(list.meta.totalItems).toBe(2)
    expect(list.items).toContainEqual(expect.objectContaining({ id: child, parentId }))
    expect((await http.delete(`${path}/${parentId}`)).body.code).toBe(200)
    expect(await db.getRepository(AiKnowledgeDocument).existsBy({ id: parentId })).toBe(false)
    expect((await http.get(`${path}/${parentId}`)).body.code).not.toBe(200)
    expect((await http.get(`${path}/${child}`)).body.data.parentId).toBeNull()
    expect((await http.post(path).send({ title: 'Invalid', content, parentId })).body.code).not.toBe(200)
  })

  it('rejects empty fields and invalid parent IDs', async () => {
    const http = request(app.getHttpServer())
    expect((await http.post(path).send({ title: ' ', content })).body.code).not.toBe(200)
    expect((await http.post(path).send({ title: 'Empty', content: '  ' })).body.code).not.toBe(200)
    expect((await http.post(path).send({ title: 'Invalid', content, parentId: 'invalid' })).body.code).not.toBe(200)
  })

  it.skipIf(!qdrant)(
    'indexes, paginates chunks, retries, searches and removes vectors',
    async () => {
      const http = request(app.getHttpServer())
      const worker = app.get(KnowledgeIndexService)
      const knowledge = app.get(KnowledgeService)
      const search = () => http.post('/ai/knowledge/search').send({ query: 'How do I request leave?' })
      const result = await http.post(path).send({
        title: 'Handbook',
        content: '# Leave\n\nRequest leave through the HR portal.\n\n# Travel\n\nBook travel in advance.',
      })
      const id = result.body.data.id
      const detail = `${path}/${id}`
      expect((await http.post(`${detail}/reindex`)).body.code).not.toBe(200)
      vi.spyOn(app.get(KnowledgeEmbeddingService), 'embedTexts').mockRejectedValueOnce(new Error('Offline'))
      await worker.processNext()
      expect((await http.get(detail)).body.data.status).toBe('failed')
      expect((await http.post(`${detail}/reindex`)).body.code).toBe(200)
      await worker.processNext()
      expect((await http.get(detail)).body.data.status).toBe('ready')
      expect(await knowledge.canSearch()).toBe(true)
      userId = '3'
      const chunks = (await http.get(`${detail}/chunks`).query({ page: 2, limit: 1 })).body.data
      expect(chunks.meta.totalItems).toBe(2)
      expect(chunks.items).toEqual([expect.objectContaining({ documentId: id, heading: 'Travel', ordinal: 1 })])
      const results = (await search()).body.data
      expect(results[0]).not.toHaveProperty('url')
      expect(results).toContainEqual(
        expect.objectContaining({
          documentId: id,
          heading: 'Leave',
          content: expect.stringContaining('HR portal'),
          title: 'Handbook',
        })
      )
      permissions = ['ai:knowledge:use']
      const matches = (await search()).body.data
      expect(matches[0]).toHaveProperty('title', 'Handbook')
      expect(matches[0]).not.toHaveProperty('url')
      permissions = ['ai:knowledge:update']
      expect((await http.post(`${detail}/reindex`)).body.code).toBe(200)
      permissions = allPermissions
      expect((await search()).body.data).toEqual([])
      await worker.processNext()
      expect((await client!.count(schema, { exact: true })).count).toBe(2)
      vi.spyOn(app.get(KnowledgeVectorService), 'remove').mockRejectedValueOnce(new Error('Offline'))
      expect((await http.delete(detail)).body.code).not.toBe(200)
      expect(await db.getRepository(AiKnowledgeDocument).existsBy({ id })).toBe(true)
      expect(await db.getRepository(AiKnowledgeChunk).countBy({ documentId: id })).toBe(2)
      expect((await http.delete(detail)).body.code).toBe(200)
      expect(await db.getRepository(AiKnowledgeDocument).existsBy({ id })).toBe(false)
      expect((await http.get(`${detail}/chunks`)).body.data.items).toEqual([])
      expect((await search()).body.data).toEqual([])
      expect(await db.getRepository(AiKnowledgeChunk).countBy({ documentId: id })).toBe(0)
      expect((await client!.count(schema, { exact: true })).count).toBe(0)
    },
    60000
  )
})
