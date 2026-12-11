import { readFile } from 'node:fs/promises'
import { MCPAdapter } from '@langchain/mcp-adapters'
import type { MCPAdapterConfig } from '@langchain/mcp-adapters'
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
import type { NextFunction, Request, Response } from 'express'
import request from 'supertest'
import { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DemoMcpTestModule } from '../../vivy-system/test/helpers/demo-mcp.module.js'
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

if (url && new URL(url).pathname !== '/vivy_ai_test')
  throw new Error('AI_TEST_PG_URL must point to the vivy_ai_test database')

let userId = '2'
let permissions = ['ai:chat:use']
let mcpServers: MCPAdapterConfig['servers'] = {}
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
    { provide: ConfigService, useValue: { get: (key: string) => (key === 'mcp.servers' ? mcpServers : options()) } },
  ],
  exports: [SecurityContext, ConfigService],
})
class ChatTestContext {}

describe.skipIf(!url)('Chat runtime against real SDK and isolated PostgreSQL', () => {
  let app: INestApplication
  let db: DataSource
  let chat: ChatService
  let stream: ChatStreamService
  let provider: Awaited<ReturnType<typeof chatProviderServer>>

  async function openApp() {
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
    await db.query(await readFile(new URL('../../../sql/postgres/vivy-ai.sql', import.meta.url), 'utf8'))
  })

  beforeEach(async () => {
    userId = '2'
    permissions = ['ai:chat:use']
    mcpServers = {}
    provider.calls.length = 0
    await db.query('TRUNCATE ai_chat_run, ai_chat_message, ai_chat_session, ai_model')
    await db.getRepository(AiModel).save({
      id: 'test-model',
      provider: ModelProvider.OPENAI,
      vendor: 'fixture',
      modelName: 'Test model',
      modelCode: 'fixture',
      secretKey: 'sk-fixture',
      baseUrl: provider.url + '/v1',
      status: '0',
    })
  })

  afterAll(async () => {
    if (db?.isInitialized) {
      await db.query('TRUNCATE ai_chat_run, ai_chat_message, ai_chat_session, ai_model')
      await db.query('DROP SCHEMA IF EXISTS ai_chat_checkpoint CASCADE')
    }
    await app?.close()
    await provider?.close()
  })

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

  function runAction(id: string, data: object) {
    return request(app.getHttpServer()).post(`/ai/chat/sessions/${id}/runs`).send(data)
  }

  async function send(id: string, message = 'Hello') {
    const response = await runAction(id, {
      action: 'send',
      modelId: 'test-model',
      message,
      clientRequestId: crypto.randomUUID(),
    })
    expect(response.headers['content-type']).toContain('text/event-stream')
    expect(response.text).not.toContain('"interrupt":')
    return parseEvents(response.text)
  }

  async function setModelCode(modelCode: string) {
    await db.getRepository(AiModel).update('test-model', { modelCode })
  }

  async function waitForApproval(id: string, message = 'Delete the test file') {
    const interrupted = (await send(id, message)).at(-1)!
    if (interrupted.type !== 'run.finished') throw new Error('Missing final event')
    const parts = interrupted.message.parts.filter((part) => part.type === 'approval')
    return { interrupted, parts, path: `/ai/chat/sessions/${id}/runs/${interrupted.run.id}` }
  }

  it('loads providers, lists only enabled models and guards every entry with the chat permission', async () => {
    const response = await request(app.getHttpServer()).get('/ai/chat/models')
    expect(response.body.code).toBe(200)
    expect(response.body.data).toEqual([
      { id: 'test-model', provider: 'openai', vendor: 'fixture', modelName: 'Test model', modelCode: 'fixture' },
    ])

    permissions = []
    expect((await request(app.getHttpServer()).post('/ai/chat/sessions')).body.code).toBe(403)
    expect(await db.getRepository(AiChatSession).count()).toBe(0)
  })

  it('creates, renames, searches and soft deletes the owned session', async () => {
    const id = await session()
    const created = await db.getRepository(AiChatSession).findOneByOrFail({ id })
    expect(created.title).toBe('\u65b0\u5bf9\u8bdd')
    expect(created.lastMessageAt).toBeNull()
    expect(created.checkpointId).toBeNull()

    await request(app.getHttpServer())
      .put(`/ai/chat/sessions/${id}`)
      .send({ title: '  Statistical analysis  ', userId: '3' })
    const renamed = await db.getRepository(AiChatSession).findOneByOrFail({ id })
    expect(renamed.title).toBe('Statistical analysis')
    expect(renamed.userId).toBe('2')

    const list = await request(app.getHttpServer()).get('/ai/chat/sessions').query({ search: 'Statistical' })
    expect(list.body.data.items.map((item: { id: string }) => item.id)).toEqual([id])

    userId = '3'
    const others = await Promise.all([
      request(app.getHttpServer()).put(`/ai/chat/sessions/${id}`).send({ title: 'Unauthorized update' }),
      request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`),
      request(app.getHttpServer()).get(`/ai/chat/sessions/${id}/messages`),
    ])
    expect(others.every((response) => response.body.code !== 200)).toBe(true)
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).title).toBe('Statistical analysis')

    userId = '2'
    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).toBe(200)
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).deleted).toBe(true)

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
    expect(end.message.parts.some((part) => part.type === 'text' && part.text.includes('Turn 1 reply'))).toBe(true)
    expect(provider.calls).toHaveLength(1)

    const first = await db.getRepository(AiChatSession).findOneByOrFail({ id })
    expect(first.checkpointId).toBeTruthy()
    expect(first.lastMessageAt).toBeTruthy()

    const next = (await send(id, 'Second message')).at(-1)!
    expect(next.type === 'run.finished' && next.run.status).toBe('completed')
    expect(
      next.type === 'run.finished' &&
        next.message.parts.some((part) => part.type === 'text' && part.text.includes('Turn 2'))
    ).toBe(true)

    expect(provider.calls).toHaveLength(2)
    expect(provider.calls[1].messages.length).toBeGreaterThan(provider.calls[0].messages.length)

    const history = await chat.history('2', id)
    expect(history.messages.map((message) => message.sequence)).toEqual([1, 2, 3, 4])
    expect(history.messages.map((message) => message.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
    expect(history.latestRun?.status).toBe('completed')
  })

  it('exposes planning and work files as parts and reuses the file in the next turn', async () => {
    const id = await session()
    const final = (await send(id, 'Create a test file')).at(-1)!
    expect(final.type === 'run.finished' && final.run.status).toBe('completed')
    if (final.type !== 'run.finished') throw new Error('Missing final event')

    const plan = final.message.parts.find((part) => part.type === 'todos')
    expect(plan?.type === 'todos' && plan.items).toEqual([{ content: 'Save the working file', status: 'completed' }])
    expect(
      final.message.parts.some(
        (part) => part.type === 'tool' && part.name === 'write_file' && part.status === 'completed'
      )
    ).toBe(true)

    expect(provider.calls[0].tools).toContain('write_todos')
    expect(provider.calls[0].tools).not.toContain('task')

    expect(provider.calls.every((call) => call.parallelToolCalls === undefined)).toBe(true)

    const next = (await send(id, 'Read the test file')).at(-1)!
    expect(next.type === 'run.finished' && next.run.status).toBe('completed')
    expect(JSON.stringify(next)).toContain('Test report contents')
  })

  describe('MCP', () => {
    let mcpApp: INestApplication
    let mcpUrl: string

    beforeAll(async () => {
      const module = await Test.createTestingModule({ imports: [DemoMcpTestModule] }).compile()
      mcpApp = module.createNestApplication()
      mcpApp.useLogger(false)
      mcpApp.use('/mcp', (req: Request, res: Response, next: NextFunction) => {
        if (req.headers.authorization !== 'Bearer fixture') {
          res.sendStatus(401)
          return
        }
        next()
      })
      await mcpApp.listen(0, '127.0.0.1')
      mcpUrl = (await mcpApp.getUrl()) + '/mcp'
      vi.stubEnv('SYSTEM_MCP_URL', undefined)
    })

    beforeEach(() => {
      mcpServers = { system: { url: mcpUrl } }
    })

    afterAll(async () => {
      vi.unstubAllEnvs()
      await mcpApp?.close()
    })

    it('discovers and calls the System MCP tool with the current token', async () => {
      const id = await session()
      const events = await send(id, 'Test an MCP tool')
      const final = events.at(-1)!
      if (final.type !== 'run.finished') throw new Error('Missing final event')
      expect(final.run.status).toBe('completed')
      expect(provider.calls[0].tools).toContain('system_system_hello')
      expect(events).toContainEqual(
        expect.objectContaining({
          type: 'message.part',
          part: expect.objectContaining({
            type: 'tool',
            name: 'system_system_hello',
            label: '\u83b7\u53d6\u7cfb\u7edf\u95ee\u5019',
            status: 'running',
          }),
        })
      )
      const greeting = '\u4f60\u597d\uff0cTest User\uff01\u6765\u81ea Vivy System MCP\u3002'
      expect(final.message.parts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'tool',
            name: 'system_system_hello',
            label: '\u83b7\u53d6\u7cfb\u7edf\u95ee\u5019',
            status: 'completed',
            output: expect.stringContaining(greeting),
          }),
          expect.objectContaining({ type: 'text', text: expect.stringContaining(greeting) }),
        ])
      )
      const history = await chat.history('2', id)
      expect(history.messages.at(-1)?.parts).toEqual(final.message.parts)
    })

    it('uses the MCP tool name when no display title is available', async () => {
      const listTools = MCPAdapter.prototype.listTools
      vi.spyOn(MCPAdapter.prototype, 'listTools').mockImplementationOnce(async function (this: MCPAdapter) {
        const tools = await listTools.apply(this, [[]])
        for (const tool of tools) tool.metadata = undefined
        return tools
      })
      const id = await session()
      const final = (await send(id, 'Test an MCP tool')).at(-1)!
      if (final.type !== 'run.finished') throw new Error('Missing final event')

      expect(final.run.status).toBe('completed')
      expect(final.message.parts).toContainEqual(
        expect.objectContaining({
          type: 'tool',
          name: 'system_system_hello',
          label: 'system_system_hello',
          status: 'completed',
          output: expect.stringContaining('\u4f60\u597d\uff0cTest User\uff01'),
        })
      )
    })

    it('lists and reads MCP resources and prompts through chat tools', async () => {
      const id = await session()
      const final = (await send(id, 'Test MCP resources and prompts')).at(-1)!
      if (final.type !== 'run.finished') throw new Error('Missing final event')
      expect(final.run.status).toBe('completed')

      const tools = final.message.parts.filter((part) => part.type === 'tool')
      expect(tools).toMatchObject(
        [
          ['mcp_list_resources', '\u5217\u51fa\u8d44\u6e90', 'vivy://demo/reports'],
          ['mcp_list_resources', '\u5217\u51fa\u8d44\u6e90', 'vivy://demo/reports/{month}'],
          ['mcp_read_resource', '\u8bfb\u53d6\u8d44\u6e90', '2026-11'],
          ['mcp_list_prompts', '\u5217\u51fa\u63d0\u793a\u8bcd\u6a21\u677f', 'system_report_summary'],
          ['mcp_get_prompt', '\u83b7\u53d6\u63d0\u793a\u8bcd\u6a21\u677f', '\u603b\u7ed3work orders\u62a5\u8868'],
        ].map(([name, label, output]) => ({
          name,
          label,
          status: 'completed',
          output: expect.stringContaining(output),
        }))
      )
      const [report] = JSON.parse(tools[2].output!) as { text: string }[]
      expect(JSON.parse(report.text)).toEqual({ month: '2026-11', completed: 24, open: 6 })
    })
  })

  it('keeps the file on rejection and resumes the same reply after restarting the app', async () => {
    const id = await session()
    await send(id, 'Create a test file')
    const checkpoint = (await db.getRepository(AiChatSession).findOneByOrFail({ id })).checkpointId
    const { interrupted, parts } = await waitForApproval(id)

    expect(interrupted.run).toMatchObject({ status: 'completed', finishedAt: expect.any(String) })
    expect(interrupted.message.status).toBe('complete')
    expect(interrupted.message.parts.some((part) => part.type === 'tool' && part.name === 'delete')).toBe(false)
    expect(parts).toEqual([
      expect.objectContaining({ status: 'waiting', content: expect.stringContaining('/report.md') }),
    ])
    expect(provider.calls).toHaveLength(4)
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).checkpointId).toBe(checkpoint)

    await app.close()
    await openApp()
    const history = (await request(app.getHttpServer()).get(`/ai/chat/sessions/${id}/messages`)).body.data
    expect(history.latestRun).toMatchObject({
      id: interrupted.run.id,
      status: 'completed',
      finishedAt: expect.any(String),
    })
    expect(history.latestRun).not.toHaveProperty('interrupt')
    expect(history.messages.at(-1)).toMatchObject({ status: 'complete', parts: interrupted.message.parts })
    const replay = await runAction(id, { action: 'resume', runId: interrupted.run.id })
    expect(parseEvents(replay.text)).toEqual([
      expect.objectContaining({
        type: 'run.finished',
        run: expect.objectContaining({
          id: interrupted.run.id,
          status: 'completed',
          finishedAt: history.latestRun.finishedAt,
        }),
        message: interrupted.message,
      }),
    ])

    const rejected = await runAction(id, {
      action: 'approval',
      runId: interrupted.run.id,
      decision: { id: parts[0].id, value: 'rejected' },
    })
    const events = parseEvents(rejected.text)
    expect(events[0]).toMatchObject({
      type: 'run.started',
      run: { id: interrupted.run.id, status: 'running', finishedAt: null },
      assistantMessage: { id: interrupted.message.id, status: 'streaming' },
    })
    const final = events.at(-1)!
    if (final.type !== 'run.finished') throw new Error('Missing final event')
    expect(final.run).toMatchObject({
      id: interrupted.run.id,
      userMessageId: interrupted.run.userMessageId,
      status: 'completed',
    })
    expect(final.message.id).toBe(interrupted.message.id)
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).checkpointId).not.toBe(checkpoint)
    expect(final.message.parts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'text', text: 'Preparing to delete the working file.' }),
        expect.objectContaining({ id: parts[0].id, status: 'rejected' }),
      ])
    )
    expect(provider.calls.at(-1)?.messages.filter((message) => message.role === 'user')).toHaveLength(2)
    expect(JSON.stringify((await send(id, 'Read the test file')).at(-1))).toContain('Test report contents')
  })

  it('requires separate responses for consecutive deletions and consumes each response once', async () => {
    const id = await session()
    await send(id, 'Create multiple test files')
    const { interrupted, parts } = await waitForApproval(id, 'Delete multiple files')
    expect(parts).toEqual([expect.objectContaining({ content: expect.stringContaining('/report.md') })])
    const submitApproval = (data: object) => runAction(id, { action: 'approval', runId: interrupted.run.id, ...data })
    const decision = { id: parts[0].id, value: 'approved' }

    const mixed = await submitApproval({ decision, answers: [{ id: 'question', content: 'Markdown' }] })
    expect(mixed.body.code).not.toBe(200)
    expect((await submitApproval({})).body.code).not.toBe(200)
    expect((await submitApproval({ decision: [decision] })).body.code).not.toBe(200)
    expect((await submitApproval({ decision: { ...decision, id: 'old-approval' } })).body.code).not.toBe(200)
    expect(
      (await submitApproval({ decision: { ...decision, value: 'invalid' } })).headers['content-type']
    ).not.toContain('text/event-stream')
    permissions = []
    expect((await submitApproval({ decision })).body.code).toBe(403)
    permissions = ['ai:chat:use']
    userId = '3'
    expect((await submitApproval({ decision })).body.code).not.toBe(200)
    userId = '2'

    const replies = await Promise.all([submitApproval({ decision }), submitApproval({ decision })])
    const streams = replies.filter((reply) => reply.headers['content-type'].includes('text/event-stream'))
    expect(streams).toHaveLength(1)
    const second = parseEvents(streams[0].text).at(-1)!
    if (second.type !== 'run.finished') throw new Error('Missing final event')
    expect(second.run).toMatchObject({ id: interrupted.run.id, status: 'completed' })
    const next = second.message.parts.find((part) => part.type === 'approval' && part.status === 'waiting')!
    expect(next).toMatchObject({ content: expect.stringContaining('/keep.md') })

    const reply = await submitApproval({ decision: { id: next.id, value: 'rejected' } })
    const final = parseEvents(reply.text).at(-1)!
    if (final.type !== 'run.finished') throw new Error('Missing final event')
    expect(final.run).toMatchObject({ id: interrupted.run.id, status: 'completed' })
    expect(
      final.message.parts.some(
        (part) => (part.type === 'approval' || part.type === 'question') && part.status === 'waiting'
      )
    ).toBe(false)
    expect(final.message.parts.filter((part) => part.type === 'approval').map((part) => part.status)).toEqual([
      'approved',
      'rejected',
    ])
    expect(await db.getRepository(AiChatRun).countBy({ sessionId: id })).toBe(2)

    const removed = (await send(id, 'Read the test file')).at(-1)!
    if (removed.type !== 'run.finished') throw new Error('Missing final event')
    expect(JSON.stringify(removed.message)).not.toContain('Test report contents')
    expect(removed.message.parts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'tool', name: 'read_file', output: expect.stringContaining('not found') }),
      ])
    )
    expect(JSON.stringify((await send(id, 'Read the retained file')).at(-1))).toContain('Retained test file contents')
  })

  it('accepts option and free-text answers through the question action before showing the next approval', async () => {
    const id = await session()
    await send(id, 'Create a test file')
    const interrupted = (await send(id, 'Ask before deleting')).at(-1)!
    if (interrupted.type !== 'run.finished') throw new Error('Missing final event')
    const run = interrupted.run
    expect(run).toMatchObject({ status: 'completed' })
    expect(interrupted.message.parts.some((part) => part.type === 'approval')).toBe(false)
    const part = interrupted.message.parts.find((item) => item.type === 'question')!
    expect(part.status).toBe('waiting')
    const [format, tone] = part.questions
    expect(format.options).toEqual(['Markdown', 'Plain text'])

    await app.close()
    await openApp()
    const history = (await request(app.getHttpServer()).get(`/ai/chat/sessions/${id}/messages`)).body.data
    expect(history.latestRun).toMatchObject({ id: run.id })
    expect(history.latestRun).not.toHaveProperty('interrupt')

    const replay = await runAction(id, { action: 'resume', runId: run.id })
    expect(parseEvents(replay.text)).toEqual([
      expect.objectContaining({
        type: 'run.finished',
        run: expect.objectContaining({ id: run.id, status: 'completed' }),
        message: interrupted.message,
      }),
    ])
    expect(replay.text).not.toContain('"interrupt":')
    const submitQuestion = (answers: object[]) => runAction(id, { action: 'question', runId: run.id, answers })
    const selected = { id: format.id, content: 'Markdown' }
    const custom = { id: tone.id, content: 'Conversational' }
    expect(
      (await runAction(id, { action: 'approval', runId: run.id, decision: { id: part.id, value: 'approved' } })).body
        .code
    ).not.toBe(200)
    expect((await submitQuestion([selected])).body.code).not.toBe(200)
    expect((await submitQuestion([selected, selected])).body.code).not.toBe(200)
    expect((await submitQuestion([[selected], custom])).body.code).not.toBe(200)
    expect((await submitQuestion([selected, { ...custom, content: '  ' }])).body.code).not.toBe(200)
    const reply = await submitQuestion([custom, selected])
    expect(reply.text).not.toContain('"interrupt":')
    const next = parseEvents(reply.text).at(-1)!
    if (next.type !== 'run.finished') throw new Error('Missing final event')
    expect(next.run).toMatchObject({ id: run.id, status: 'completed' })
    expect(next.message.id).toBe(interrupted.message.id)
    expect(next.message.parts).toContainEqual({ ...part, status: 'answered', answers: [selected, custom] })
    expect(provider.calls.at(-1)?.messages.at(-1)).toMatchObject({
      role: 'tool',
      content: JSON.stringify([
        { question: format.content, answer: selected.content },
        { question: tone.content, answer: custom.content },
      ]),
    })
    expect((await submitQuestion([selected, custom])).body.code).not.toBe(200)
    const approval = next.message.parts.find((item) => item.type === 'approval')!
    const approved = await runAction(id, {
      action: 'approval',
      runId: run.id,
      decision: { id: approval.id, value: 'approved' },
    })
    const final = parseEvents(approved.text).at(-1)!
    if (final.type !== 'run.finished') throw new Error('Missing final event')
    expect(
      final.message.parts.some(
        (part) => (part.type === 'approval' || part.type === 'question') && part.status === 'waiting'
      )
    ).toBe(false)
    expect(final.message.parts).toContainEqual(expect.objectContaining({ id: approval.id, status: 'approved' }))
    expect(final.message.parts).toContainEqual(
      expect.objectContaining({ type: 'tool', name: 'delete', status: 'completed' })
    )
  })

  it('runs only the first of consecutive gated calls and defers the rest to the next turn', async () => {
    const id = await session()
    await send(id, 'Create multiple test files')
    const first = (await send(id, 'Delete files in parallel')).at(-1)!
    if (first.type !== 'run.finished') throw new Error('Missing final event')

    expect(first.run).toMatchObject({ status: 'completed' })
    const waiting = first.message.parts.filter((part) => part.type === 'approval')
    expect(waiting).toHaveLength(1)
    expect(waiting[0]).toMatchObject({ status: 'waiting', content: expect.stringContaining('/report.md') })
    expect(first.message.parts.some((part) => part.type === 'tool' && part.name === 'delete')).toBe(false)
    expect(provider.calls.at(-1)?.parallelToolCalls).toBeUndefined()

    const approved = await runAction(id, {
      action: 'approval',
      runId: first.run.id,
      decision: { id: waiting[0].id, value: 'approved' },
    })
    const final = parseEvents(approved.text).at(-1)!
    if (final.type !== 'run.finished') throw new Error('Missing final event')
    expect(final.run.status).toBe('completed')
    expect(
      final.message.parts.some(
        (part) => (part.type === 'approval' || part.type === 'question') && part.status === 'waiting'
      )
    ).toBe(false)
    expect(final.message.parts.filter((part) => part.type === 'tool' && part.name === 'delete')).toHaveLength(1)

    const toolMessages = provider.calls.at(-1)?.messages.filter((message) => message.role === 'tool') ?? []
    expect(toolMessages.some((message) => message.content.includes('\u672c\u8f6e\u672a\u6267\u884c'))).toBe(true)

    expect(JSON.stringify((await send(id, 'Read the retained file')).at(-1))).toContain('Retained test file contents')
    expect(JSON.stringify((await send(id, 'Read the test file')).at(-1))).not.toContain('Test report contents')
  })

  it('defers writes sent in the same model response as a pending approval', async () => {
    const id = await session()
    await send(id, 'Create a test file')
    const { interrupted, parts } = await waitForApproval(id, 'Delete and write files in parallel')
    expect(parts).toMatchObject([{ status: 'waiting', content: expect.stringContaining('/report.md') }])
    expect(interrupted.message.parts.some((part) => part.type === 'tool' && part.name === 'write_file')).toBe(false)

    const reply = await runAction(id, {
      action: 'approval',
      runId: interrupted.run.id,
      decision: { id: parts[0].id, value: 'approved' },
    })
    expect(parseEvents(reply.text).at(-1)).toMatchObject({ type: 'run.finished', run: { status: 'completed' } })
    expect((await send(id, 'Read the retained file')).at(-1)).toMatchObject({
      message: {
        parts: expect.arrayContaining([
          expect.objectContaining({ type: 'tool', name: 'read_file', output: expect.stringContaining('not found') }),
        ]),
      },
    })
  })

  it('blocks new runs while interrupted and can cancel the approval without deleting the file', async () => {
    const id = await session()
    const previous = (await send(id, 'Create a test file')).at(-1)!
    if (previous.type !== 'run.finished') throw new Error('Missing final event')
    const { interrupted, parts, path } = await waitForApproval(id)
    await expect(db.getRepository(AiChatRun).update(previous.run.id, { status: 'running' })).rejects.toMatchObject({
      constraint: 'uq_ai_chat_run_running',
    })
    const blocked = await runAction(id, {
      action: 'send',
      modelId: 'test-model',
      message: 'Hello',
      clientRequestId: crypto.randomUUID(),
    })
    expect(blocked.body.code).not.toBe(200)
    const retry = await runAction(id, {
      action: 'retry',
      runId: interrupted.run.id,
      modelId: 'test-model',
      clientRequestId: crypto.randomUUID(),
    })
    expect(retry.body.message).toContain('\u5f85\u5904\u7406\u7684\u4e2d\u65ad')
    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).not.toBe(200)

    const cancelled = await request(app.getHttpServer()).post(`${path}/cancel`)
    expect(cancelled.body.data).toMatchObject({ id: interrupted.run.id, status: 'cancelled' })
    expect(cancelled.body.data).not.toHaveProperty('interrupt')
    const replay = parseEvents((await runAction(id, { action: 'resume', runId: interrupted.run.id })).text)[0]
    if (replay.type !== 'run.finished') throw new Error('Missing final event')
    expect(replay.message.status).toBe('cancelled')
    expect(replay.message.parts).toContainEqual(expect.objectContaining({ id: parts[0].id, status: 'cancelled' }))
    const stale = await runAction(id, {
      action: 'approval',
      runId: interrupted.run.id,
      decision: { id: parts[0].id, value: 'approved' },
    })
    expect(stale.body.code).not.toBe(200)
    expect(JSON.stringify((await send(id, 'Read the test file')).at(-1))).toContain('Test report contents')
  })

  it('honors a cancellation received as an approval interrupt is saved', async () => {
    const id = await session()
    await send(id, 'Create a test file')

    const finish = stream.finish.bind(stream)
    vi.spyOn(stream, 'finish').mockImplementationOnce(async (...args) => {
      const [run] = args
      const response = await request(app.getHttpServer()).post(`/ai/chat/sessions/${id}/runs/${run.id}/cancel`)
      expect(response.body.data).toMatchObject({ status: 'running' })
      expect(response.body.data).not.toHaveProperty('interrupt')
      return finish(...args)
    })

    const { interrupted, parts } = await waitForApproval(id)
    expect(interrupted.run.status).toBe('cancelled')
    expect(interrupted.message.status).toBe('cancelled')
    expect(parts).toEqual([expect.objectContaining({ status: 'cancelled' })])
    expect(JSON.stringify((await send(id, 'Read the test file')).at(-1))).toContain('Test report contents')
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
    const retry = { action: 'retry', runId: failed.run.id, modelId: 'test-model', clientRequestId: crypto.randomUUID() }
    const retried = parseEvents((await runAction(id, retry)).text)
    const end = retried.at(-1)!
    if (end.type !== 'run.finished') throw new Error('Missing final event')
    expect(end.run.status).toBe('completed')

    const history = await chat.history('2', id)
    expect(history.messages.map((message) => message.role)).toEqual(['user', 'assistant', 'assistant'])
    expect(history.latestRun?.userMessageId).toBe(failed.run.userMessageId)
    expect(history.latestRun?.status).toBe('completed')

    const repeated = parseEvents((await runAction(id, retry)).text)
    expect(repeated).toMatchObject([{ type: 'run.finished', run: { id: end.run.id } }])
    const again = await runAction(id, { ...retry, clientRequestId: crypto.randomUUID() })
    expect(again.body.code).not.toBe(200)
  })

  it('reuses a send request ID for recovery without executing the model twice', async () => {
    const id = await session()
    const data = { action: 'send', modelId: 'test-model', message: 'Hello', clientRequestId: crypto.randomUUID() }
    const [first, second] = await Promise.all([runAction(id, data), runAction(id, data)])
    const end = parseEvents(first.text).at(-1)!
    if (end.type !== 'run.finished') throw new Error('Missing final event')
    expect(parseEvents(second.text).at(-1)).toMatchObject({ type: 'run.finished', run: { id: end.run.id } })

    const replay = parseEvents((await runAction(id, data)).text)
    expect(replay).toMatchObject([{ type: 'run.finished', run: { id: end.run.id } }])
    expect(replay[0]).not.toHaveProperty('userMessage')
    const history = await chat.history('2', id)
    expect(history.messages).toContainEqual(expect.objectContaining({ id: end.run.userMessageId, role: 'user' }))
    expect((await runAction(id, { ...data, message: 'Different message' })).body.code).not.toBe(200)
    expect(await db.getRepository(AiChatRun).countBy({ sessionId: id })).toBe(1)
    expect(provider.calls).toHaveLength(1)
  })

  it('reconnects a detached stream and cancels it without losing the partial answer', async () => {
    const id = await session()
    await setModelCode('slow')
    const response = await fetch(`${await app.getUrl()}/ai/chat/sessions/${id}/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'send',
        modelId: 'test-model',
        message: 'Message',
        clientRequestId: crypto.randomUUID(),
      }),
    })
    const reader = response.body!.getReader()
    const decoder = new TextDecoder()
    let text = ''

    while (!text.includes('message.delta')) {
      const chunk = await reader.read()
      if (chunk.done) break
      text += decoder.decode(chunk.value, { stream: true })
    }
    const started = agentStreamEventSchema.parse(JSON.parse(text.split('\n\n')[0].slice(6)))
    if (started.type !== 'run.started') throw new Error('Missing start event')

    await reader.cancel()
    const resumed = await fetch(`${await app.getUrl()}/ai/chat/sessions/${id}/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'resume', runId: started.run.id }),
    })
    expect(resumed.headers.get('Content-Type')).toContain('text/event-stream')

    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).not.toBe(200)
    const cancel = await request(app.getHttpServer()).post(`/ai/chat/sessions/${id}/runs/${started.run.id}/cancel`)
    expect(cancel.body.code).toBe(200)

    const events = parseEvents(await resumed.text())
    expect(events[0]).toMatchObject({ type: 'run.started', run: { id: started.run.id } })
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'message.part',
        part: expect.objectContaining({ type: 'text', text: 'Partial reply' }),
      })
    )
    const final = events.at(-1)!
    expect(final.type === 'run.finished' && final.run.status).toBe('cancelled')
    expect(JSON.stringify(final)).toContain('Partial reply')
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).checkpointId).toBeNull()

    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).toBe(200)
  })

  it('allows a single running attempt per session and rejects unknown runs', async () => {
    const id = await session()
    const results = await Promise.allSettled([
      chat.prepare('2', id, {
        action: 'send',
        modelId: 'test-model',
        message: 'Message',
        clientRequestId: crypto.randomUUID(),
      }),
      chat.prepare('2', id, {
        action: 'send',
        modelId: 'test-model',
        message: 'Message',
        clientRequestId: crypto.randomUUID(),
      }),
    ])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    const prepared = results.find((result) => result.status === 'fulfilled')
    if (prepared?.status !== 'fulfilled' || !('run' in prepared.value)) throw new Error('Missing prepared run')

    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).not.toBe(200)
    expect((await request(app.getHttpServer()).post(`/ai/chat/sessions/${id}/runs/missing/cancel`)).body.code).not.toBe(
      200
    )

    const unavailable = await runAction(id, { action: 'resume', runId: prepared.value.run.id })
    expect(unavailable.body.code).toBe(503)

    await stream.finish(prepared.value.run, 'cancelled', null, null, [])
    expect((await db.getRepository(AiChatSession).findOneByOrFail({ id })).checkpointId).toBeNull()
    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).toBe(200)
  })

  it('rejects disabled models, blank content and malformed payloads without side effects', async () => {
    const id = await session()
    await db.getRepository(AiModel).update('test-model', { status: '1' })
    const disabled = await request(app.getHttpServer())
      .post(`/ai/chat/sessions/${id}/runs`)
      .send({ action: 'send', modelId: 'test-model', message: 'Message', clientRequestId: crypto.randomUUID() })
    expect(disabled.body.code).not.toBe(200)

    await db.getRepository(AiModel).update('test-model', { status: '0' })
    const invalid = await Promise.all([
      request(app.getHttpServer()).put(`/ai/chat/sessions/${id}`).send({ title: '   ' }),
      request(app.getHttpServer())
        .post(`/ai/chat/sessions/${id}/runs`)
        .send({ action: 'send', modelId: 'test-model', message: '   ', clientRequestId: crypto.randomUUID() }),
      request(app.getHttpServer())
        .post(`/ai/chat/sessions/${id}/runs`)
        .send({ action: 'send', modelId: 'test-model', message: 'Message', clientRequestId: 'not-uuid' }),
    ])
    expect(invalid.every((response) => response.body.code !== 200)).toBe(true)

    expect(await db.getRepository(AiChatRun).count()).toBe(0)
    expect(await db.getRepository(AiChatMessage).count()).toBe(0)
    expect(provider.calls).toHaveLength(0)
  })
})
