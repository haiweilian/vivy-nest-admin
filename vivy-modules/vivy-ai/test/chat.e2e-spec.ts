import { readFile } from 'node:fs/promises'
import { Global, Module } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import { TypeOrmModule } from '@nestjs/typeorm'
import { ConfigService } from '@vivy-common/config'
import { SecurityContext } from '@vivy-common/core'
import { ServiceExceptionFilter } from '@vivy-common/core/lib/exceptions-filters/service.filter.js'
import { ValidationPipe } from '@vivy-common/core/lib/pipes/validation.pipe.js'
import { AuthService } from '@vivy-common/security'
import { RequireAuthGuard } from '@vivy-common/security/lib/guards/require-auth.guard.js'
import request from 'supertest'
import { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ChatStreamService } from '../src/modules/chat/chat-stream.service.js'
import { ChatModule } from '../src/modules/chat/chat.module.js'
import { ChatService } from '../src/modules/chat/chat.service.js'
import { AiChatMessage } from '../src/modules/chat/entities/ai-chat-message.entity.js'
import { AiChatRun } from '../src/modules/chat/entities/ai-chat-run.entity.js'
import { AiChatSession } from '../src/modules/chat/entities/ai-chat-session.entity.js'
import { agentStreamEventSchema } from '../src/modules/chat/schemas.js'
import type { AgentStreamEvent } from '../src/modules/chat/schemas.js'
import { AiModel } from '../src/modules/model/entities/ai-model.entity.js'
import { ModelProvider } from '../src/modules/model/model.types.js'
import { chatProviderServer } from './helpers/chat-provider-server.js'

const url = process.env.AI_TEST_PG_URL

// 下方会清空业务测试表，只允许显式配置隔离库；未配置时整个集成测试组跳过。
if (url && new URL(url).pathname !== '/vivy_ai_test') throw new Error('AI_TEST_PG_URL 必须使用 vivy_ai_test')

let userId = '2'
let permissions = ['ai:chat:use']
const identity = {
  getUserId: () => userId,
  getUserName: () => 'chat-tester',
  getToken: () => 'fixture',
  getLoginUser: () => ({ roles: ['common'], permissions }),
}
const options = () => {
  const parsed = new URL(url!)
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: 'vivy_ai_test',
  }
}

@Global()
@Module({
  providers: [
    { provide: SecurityContext, useValue: identity },
    { provide: ConfigService, useValue: { get: options } },
  ],
  exports: [SecurityContext, ConfigService],
})
class ChatTestContext {}

/** 会话三表由实体定义，sql/postgres 只维护 ai_model，测试库每次启动按实体重建 */
const chatSchema = `
DROP TABLE IF EXISTS "public"."ai_chat_run" CASCADE;
DROP TABLE IF EXISTS "public"."ai_chat_message" CASCADE;
DROP TABLE IF EXISTS "public"."ai_chat_session" CASCADE;

CREATE TABLE "public"."ai_chat_session" (
  "id" varchar(36) NOT NULL,
  "user_id" varchar(36) NOT NULL,
  "title" varchar(100) NOT NULL DEFAULT '新对话',
  "deleted" boolean NOT NULL DEFAULT false,
  "last_message_at" timestamp(6),
  "checkpoint_id" varchar(100),
  "create_time" timestamp(6) NOT NULL DEFAULT now(),
  "update_time" timestamp(6) NOT NULL DEFAULT now(),
  PRIMARY KEY ("id")
);
CREATE INDEX "idx_ai_chat_session_owner" ON "public"."ai_chat_session" ("user_id", "deleted");

CREATE TABLE "public"."ai_chat_message" (
  "id" varchar(36) NOT NULL,
  "session_id" varchar(36) NOT NULL,
  "run_id" varchar(36),
  "sequence" integer NOT NULL,
  "role" varchar(20) NOT NULL,
  "parts" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" varchar(20) NOT NULL,
  "error" text,
  "create_time" timestamp(6) NOT NULL DEFAULT now(),
  "update_time" timestamp(6) NOT NULL DEFAULT now(),
  PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "uq_ai_chat_message_sequence" ON "public"."ai_chat_message" ("session_id", "sequence");

CREATE TABLE "public"."ai_chat_run" (
  "id" varchar(36) NOT NULL,
  "session_id" varchar(36) NOT NULL,
  "client_request_id" varchar(36) NOT NULL,
  "model_id" varchar(36),
  "user_message_id" varchar(36) NOT NULL,
  "assistant_message_id" varchar(36) NOT NULL,
  "retry_of" varchar(36),
  "status" varchar(20) NOT NULL,
  "context" jsonb NOT NULL,
  "base_checkpoint_id" varchar(100),
  "cancel_requested_at" timestamp(6),
  "finished_at" timestamp(6),
  "usage" jsonb,
  "error" text,
  "create_time" timestamp(6) NOT NULL DEFAULT now(),
  "update_time" timestamp(6) NOT NULL DEFAULT now(),
  PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "uq_ai_chat_run_request" ON "public"."ai_chat_run" ("session_id", "client_request_id");
CREATE UNIQUE INDEX "uq_ai_chat_run_running" ON "public"."ai_chat_run" ("session_id") WHERE "status" = 'running';
`

describe.skipIf(!url)('Chat runtime against real SDK and isolated PostgreSQL', () => {
  let app: INestApplication
  let db: DataSource
  let chat: ChatService
  let stream: ChatStreamService
  let provider: Awaited<ReturnType<typeof chatProviderServer>>

  async function openApp() {
    // 复用真实聊天模块与认证守卫，仅替换身份、数据库配置和外部模型服务。
    const module = await Test.createTestingModule({
      imports: [
        ChatTestContext,
        TypeOrmModule.forRoot({
          type: 'postgres',
          url,
          entities: [AiModel, AiChatSession, AiChatMessage, AiChatRun],
          synchronize: false,
        }),
        ChatModule,
      ],
      providers: [AuthService, { provide: APP_GUARD, useClass: RequireAuthGuard }],
    }).compile()
    db = module.get(DataSource)
    chat = module.get(ChatService)
    stream = module.get(ChatStreamService)
    app = module.createNestApplication()
    app.useLogger(false)
    app.useGlobalPipes(ValidationPipe)
    app.useGlobalFilters(new ServiceExceptionFilter())
    await app.listen(0, '127.0.0.1')
  }

  beforeAll(async () => {
    provider = await chatProviderServer()
    await openApp()
    await db.query(chatSchema)
    await db.query(await readFile(new URL('../../../sql/postgres/vivy-ai.sql', import.meta.url), 'utf8'))
  })

  beforeEach(async () => {
    // 每个用例重新准备身份与模型，避免上一轮的权限、运行或故障影响下一轮。
    userId = '2'
    permissions = ['ai:chat:use']
    provider.calls.length = 0
    await db.query('TRUNCATE ai_chat_run, ai_chat_message, ai_chat_session, ai_model')
    await db.getRepository(AiModel).save({
      id: 'test-model',
      provider: ModelProvider.OPENAI,
      vendor: 'fixture',
      modelName: '测试模型',
      modelCode: 'fixture',
      secretKey: 'sk-fixture',
      baseUrl: provider.url + '/v1',
      status: '0',
    })
  })

  afterAll(async () => {
    // 业务表和Saver schema都属于隔离库，测试结束后一起清理，再关闭应用与模型服务。
    if (db?.isInitialized) {
      await db.query('TRUNCATE ai_chat_run, ai_chat_message, ai_chat_session, ai_model')
      await db.query('DROP SCHEMA IF EXISTS ai_chat_checkpoint CASCADE')
    }
    await app?.close()
    await provider?.close()
  })

  /** 只解析SSE的data帧，并用业务协议校验每个事件 */
  function parseEvents(text: string): AgentStreamEvent[] {
    return text
      .split('\n\n')
      .filter((frame) => frame.startsWith('data: '))
      .map((frame) => agentStreamEventSchema.parse(JSON.parse(frame.slice(6))))
  }

  async function session() {
    const response = await request(app.getHttpServer()).post('/ai/chat/sessions')
    expect(response.body.code).toBe(200)
    return response.body.data.id as string
  }

  async function send(id: string, message = '你好') {
    const response = await request(app.getHttpServer())
      .post(`/ai/chat/sessions/${id}/runs`)
      .send({ modelId: 'test-model', message, clientRequestId: crypto.randomUUID() })
    expect(response.headers['content-type']).toContain('text/event-stream')
    return parseEvents(response.text)
  }

  async function setModelCode(modelCode: string) {
    await db.getRepository(AiModel).update('test-model', { modelCode })
  }

  it('loads providers, lists only enabled models and guards every entry with the chat permission', async () => {
    const response = await request(app.getHttpServer()).get('/ai/chat/models')
    expect(response.body.code).toBe(200)
    expect(response.body.data).toEqual([
      { id: 'test-model', provider: 'openai', vendor: 'fixture', modelName: '测试模型', modelCode: 'fixture' },
    ])

    permissions = []
    expect((await request(app.getHttpServer()).post('/ai/chat/sessions')).body.code).toBe(403)
    expect(await db.getRepository(AiChatSession).count()).toBe(0)
  })

  it('creates, renames, searches and soft deletes the owned session', async () => {
    const id = await session()
    const created = await db.getRepository(AiChatSession).findOneByOrFail({ id })
    expect(created.title).toBe('新对话')
    expect(created.lastMessageAt).toBeNull()
    expect(created.checkpointId).toBeNull()

    await request(app.getHttpServer()).put(`/ai/chat/sessions/${id}`).send({ title: '  统计分析  ', userId: '3' })
    const renamed = await db.getRepository(AiChatSession).findOneByOrFail({ id })
    expect(renamed.title).toBe('统计分析')
    expect(renamed.userId).toBe('2')

    const list = await request(app.getHttpServer()).get('/ai/chat/sessions').query({ search: '统计' })
    expect(list.body.data.items.map((item: { id: string }) => item.id)).toEqual([id])

    userId = '3'
    const others = await Promise.all([
      request(app.getHttpServer()).put(`/ai/chat/sessions/${id}`).send({ title: '越权' }),
      request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`),
      request(app.getHttpServer()).get(`/ai/chat/sessions/${id}/messages`),
    ])
    expect(others.every((response) => response.body.code !== 200)).toBe(true)
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).title).toBe('统计分析')

    userId = '2'
    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).toBe(200)
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).deleted).toBe(true)
    // 软删除后历史入口同样按属主校验失败
    expect((await request(app.getHttpServer()).get(`/ai/chat/sessions/${id}/messages`)).body.code).not.toBe(200)
  })

  it('streams a completed run, saves ordered parts and continues from the successful checkpoint', async () => {
    const id = await session()
    const events = await send(id)
    expect(events[0].type).toBe('run.started')
    expect(events.some((event) => event.type === 'message.delta')).toBe(true)

    const end = events.at(-1)!
    expect(end.type).toBe('run.finished')
    if (end.type !== 'run.finished') throw new Error('Missing final event')
    expect(end.run.status).toBe('completed')
    expect(end.run.error).toBeNull()
    expect(end.run.finishedAt).toBeTruthy()
    expect(end.message.status).toBe('complete')
    expect(end.message.parts.some((part) => part.type === 'text' && part.text.includes('第1轮回复'))).toBe(true)
    expect(provider.calls).toHaveLength(1)

    const first = await db.getRepository(AiChatSession).findOneByOrFail({ id })
    expect(first.checkpointId).toBeTruthy()
    expect(first.lastMessageAt).toBeTruthy()

    const next = (await send(id, '第二条')).at(-1)!
    expect(next.type === 'run.finished' && next.run.status).toBe('completed')
    expect(
      next.type === 'run.finished' &&
        next.message.parts.some((part) => part.type === 'text' && part.text.includes('第2轮'))
    ).toBe(true)
    // 第二轮带上了第一轮历史，说明执行确实从成功检查点继续
    expect(provider.calls).toHaveLength(2)
    expect(provider.calls[1].messages.length).toBeGreaterThan(provider.calls[0].messages.length)

    const history = await chat.history('2', id)
    expect(history.messages.map((message) => message.sequence)).toEqual([1, 2, 3, 4])
    expect(history.messages.map((message) => message.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
    expect(history.latestRun?.status).toBe('completed')
  })

  it('exposes planning and work files as parts and reuses the file in the next turn', async () => {
    const id = await session()
    const final = (await send(id, '测试文件')).at(-1)!
    expect(final.type === 'run.finished' && final.run.status).toBe('completed')
    if (final.type !== 'run.finished') throw new Error('Missing final event')

    const plan = final.message.parts.find((part) => part.type === 'todos')
    expect(plan?.type === 'todos' && plan.items).toEqual([{ content: '保存工作文件', status: 'completed' }])
    expect(
      final.message.parts.some(
        (part) => part.type === 'tool' && part.name === 'write_file' && part.status === 'completed'
      )
    ).toBe(true)
    // 只暴露当前 Agent 的工具，多智能体编排工具不应出现在清单里
    expect(provider.calls[0].tools).toContain('write_todos')
    expect(provider.calls[0].tools).not.toContain('task')

    const next = (await send(id, '读取文件')).at(-1)!
    expect(next.type === 'run.finished' && next.run.status).toBe('completed')
    expect(JSON.stringify(next)).toContain('测试报告内容')
  })

  it('keeps failed attempts, retries the same user message and refuses other retries', async () => {
    const id = await session()
    await setModelCode('fail')
    const failed = (await send(id)).at(-1)!
    if (failed.type !== 'run.finished') throw new Error('Missing failed event')
    expect(failed.run.status).toBe('failed')
    expect(failed.run.error).toBeTruthy()
    expect(failed.message.status).toBe('failed')
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).checkpointId).toBeNull()

    await setModelCode('fixture')
    const retried = parseEvents(
      (
        await request(app.getHttpServer())
          .post(`/ai/chat/sessions/${id}/runs/${failed.run.id}/retry`)
          .send({ modelId: 'test-model', clientRequestId: crypto.randomUUID() })
      ).text
    )
    const end = retried.at(-1)!
    expect(end.type === 'run.finished' && end.run.status).toBe('completed')

    const history = await chat.history('2', id)
    expect(history.messages.map((message) => message.role)).toEqual(['user', 'assistant', 'assistant'])
    expect(history.latestRun?.userMessageId).toBe(failed.run.userMessageId)
    expect(history.latestRun?.status).toBe('completed')

    // 最新尝试已成功，不再允许重试
    const again = await request(app.getHttpServer())
      .post(`/ai/chat/sessions/${id}/runs/${failed.run.id}/retry`)
      .send({ modelId: 'test-model', clientRequestId: crypto.randomUUID() })
    expect(again.body.code).not.toBe(200)
  })

  it('cancels the executing stream and keeps the partial answer', async () => {
    const id = await session()
    await setModelCode('slow')
    const response = await fetch(`${await app.getUrl()}/ai/chat/sessions/${id}/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelId: 'test-model', message: '消息', clientRequestId: crypto.randomUUID() }),
    })
    const reader = response.body!.getReader()
    const decoder = new TextDecoder()
    let text = ''
    // 等待真实增量到达后再停止，确保覆盖已经产生正文的执行中连接
    while (!text.includes('message.delta')) {
      const chunk = await reader.read()
      if (chunk.done) break
      text += decoder.decode(chunk.value, { stream: true })
    }
    const started = agentStreamEventSchema.parse(JSON.parse(text.split('\n\n')[0].slice(6)))
    if (started.type !== 'run.started') throw new Error('Missing start event')

    // 运行中拒绝删除会话
    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).not.toBe(200)
    const cancel = await request(app.getHttpServer()).post(`/ai/chat/sessions/${id}/runs/${started.run.id}/cancel`)
    expect(cancel.body.code).toBe(200)

    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      text += decoder.decode(chunk.value, { stream: true })
    }
    const final = parseEvents(text).at(-1)!
    expect(final.type === 'run.finished' && final.run.status).toBe('cancelled')
    expect(JSON.stringify(final)).toContain('部分回复')
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).checkpointId).toBeNull()

    // 停止后会话可以删除
    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).toBe(200)
  })

  it('allows a single running attempt per session and rejects unknown runs', async () => {
    const id = await session()
    const results = await Promise.allSettled([
      chat.prepare('2', id, { modelId: 'test-model', message: '消息', clientRequestId: crypto.randomUUID() }),
      chat.prepare('2', id, { modelId: 'test-model', message: '消息', clientRequestId: crypto.randomUUID() }),
    ])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    const prepared = results.find((result) => result.status === 'fulfilled')
    if (prepared?.status !== 'fulfilled') throw new Error('Missing prepared run')

    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).not.toBe(200)
    expect((await request(app.getHttpServer()).post(`/ai/chat/sessions/${id}/runs/missing/cancel`)).body.code).not.toBe(
      200
    )

    // 停止不推进检查点，会话恢复为可删除
    await stream.finish(prepared.value.run.id, 'cancelled', null, null, [])
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).checkpointId).toBeNull()
    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).toBe(200)
  })

  it('rejects disabled models, blank content and malformed payloads without side effects', async () => {
    const id = await session()
    await db.getRepository(AiModel).update('test-model', { status: '1' })
    const disabled = await request(app.getHttpServer())
      .post(`/ai/chat/sessions/${id}/runs`)
      .send({ modelId: 'test-model', message: '消息', clientRequestId: crypto.randomUUID() })
    expect(disabled.body.code).not.toBe(200)

    await db.getRepository(AiModel).update('test-model', { status: '0' })
    const invalid = await Promise.all([
      request(app.getHttpServer()).put(`/ai/chat/sessions/${id}`).send({ title: '   ' }),
      request(app.getHttpServer())
        .post(`/ai/chat/sessions/${id}/runs`)
        .send({ modelId: 'test-model', message: '   ', clientRequestId: crypto.randomUUID() }),
      request(app.getHttpServer())
        .post(`/ai/chat/sessions/${id}/runs`)
        .send({ modelId: 'test-model', message: '消息', clientRequestId: 'not-uuid' }),
    ])
    expect(invalid.every((response) => response.body.code !== 200)).toBe(true)

    expect(await db.getRepository(AiChatRun).count()).toBe(0)
    expect(await db.getRepository(AiChatMessage).count()).toBe(0)
    expect(provider.calls).toHaveLength(0)
  })
})
