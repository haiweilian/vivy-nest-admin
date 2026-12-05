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
import { McpModule } from '../../vivy-system/src/modules/mcp/mcp.module.js'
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
    await db.query(await readFile(new URL('../../../sql/postgres/vivy-ai.sql', import.meta.url), 'utf8'))
  })

  beforeEach(async () => {
    // 每个用例重新准备身份与模型，避免上一轮的权限、运行或故障影响下一轮。
    userId = '2'
    permissions = ['ai:chat:use']
    mcpServers = {}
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
    expect(response.text).not.toContain('"interrupt":')
    return parseEvents(response.text)
  }

  async function setModelCode(modelCode: string) {
    await db.getRepository(AiModel).update('test-model', { modelCode })
  }

  async function waitForApproval(id: string, message = '删除文件') {
    const interrupted = (await send(id, message)).at(-1)!
    if (interrupted.type !== 'run.finished') throw new Error('Missing final event')
    const parts = interrupted.message.parts.filter((part) => part.type === 'approval')
    return { interrupted, parts, path: `/ai/chat/sessions/${id}/runs/${interrupted.run.id}` }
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
    // 不再关闭供应商并行，交给批次策略约束需要确认的调用
    expect(provider.calls.every((call) => call.parallelToolCalls === undefined)).toBe(true)

    const next = (await send(id, '读取文件')).at(-1)!
    expect(next.type === 'run.finished' && next.run.status).toBe('completed')
    expect(JSON.stringify(next)).toContain('测试报告内容')
  })

  describe('MCP', () => {
    let mcpApp: INestApplication
    let mcpUrl: string

    beforeAll(async () => {
      // 启动真实的 System MCP 模块，用测试身份校验 AI 转发的请求头。
      const module = await Test.createTestingModule({ imports: [McpModule] }).compile()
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
      const events = await send(id, '测试 MCP 工具')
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
            label: '获取系统问候',
            status: 'running',
          }),
        })
      )
      const greeting = '你好，测试用户！来自 Vivy System MCP。'
      expect(final.message.parts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'tool',
            name: 'system_system_hello',
            label: '获取系统问候',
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
      const final = (await send(id, '测试 MCP 工具')).at(-1)!
      if (final.type !== 'run.finished') throw new Error('Missing final event')

      expect(final.run.status).toBe('completed')
      expect(final.message.parts).toContainEqual(
        expect.objectContaining({
          type: 'tool',
          name: 'system_system_hello',
          label: 'system_system_hello',
          status: 'completed',
          output: expect.stringContaining('你好，测试用户！'),
        })
      )
    })

    it('lists and reads MCP resources and prompts through chat tools', async () => {
      const id = await session()
      const final = (await send(id, '测试 MCP 资源和提示词')).at(-1)!
      if (final.type !== 'run.finished') throw new Error('Missing final event')
      expect(final.run.status).toBe('completed')

      const tools = final.message.parts.filter((part) => part.type === 'tool')
      expect(tools).toMatchObject(
        [
          ['mcp_list_resources', '列出资源', 'vivy://demo/reports'],
          ['mcp_list_resources', '列出资源', 'vivy://demo/reports/{month}'],
          ['mcp_read_resource', '读取资源', '2026-11'],
          ['mcp_list_prompts', '列出提示词模板', 'system_report_summary'],
          ['mcp_get_prompt', '获取提示词模板', '总结工单报表'],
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
    await send(id, '测试文件')
    const checkpoint = (await db.getRepository(AiChatSession).findOneByOrFail({ id })).checkpointId
    const { interrupted, parts, path } = await waitForApproval(id)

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
    const replay = await request(app.getHttpServer()).post(`${path}/resume`)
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

    const rejected = await request(app.getHttpServer())
      .post(`${path}/respond`)
      .send({
        decisions: [{ id: parts[0].id, decision: 'reject' }],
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
        expect.objectContaining({ type: 'text', text: '准备删除工作文件。' }),
        expect.objectContaining({ id: parts[0].id, status: 'rejected' }),
      ])
    )
    expect(provider.calls.at(-1)?.messages.filter((message) => message.role === 'user')).toHaveLength(2)
    expect(JSON.stringify((await send(id, '读取文件')).at(-1))).toContain('测试报告内容')
  })

  it('requires separate responses for consecutive deletions and consumes each response once', async () => {
    const id = await session()
    await send(id, '测试批量文件')
    const { interrupted, parts, path } = await waitForApproval(id, '批量删除文件')
    expect(parts).toEqual([expect.objectContaining({ content: expect.stringContaining('/report.md') })])
    const decision = { id: parts[0].id, decision: 'approve' }
    const respond = (decisions: unknown) => request(app.getHttpServer()).post(`${path}/respond`).send({ decisions })

    const mixed = await request(app.getHttpServer())
      .post(`${path}/respond`)
      .send({ decisions: [decision], answers: [{ id: 'question', content: 'Markdown' }] })
    expect(mixed.body.code).not.toBe(200)
    expect((await respond(undefined)).body.code).not.toBe(200)
    expect((await respond([decision, decision])).body.code).not.toBe(200)
    expect((await respond([{ ...decision, id: 'old-approval' }])).body.code).not.toBe(200)
    expect((await respond([{ ...decision, decision: 'edit' }])).headers['content-type']).not.toContain(
      'text/event-stream'
    )
    permissions = []
    expect((await respond([decision])).body.code).toBe(403)
    permissions = ['ai:chat:use']
    userId = '3'
    expect((await respond([decision])).body.code).not.toBe(200)
    userId = '2'

    const replies = await Promise.all([respond([decision]), respond([decision])])
    const streams = replies.filter((reply) => reply.headers['content-type'].includes('text/event-stream'))
    expect(streams).toHaveLength(1)
    const second = parseEvents(streams[0].text).at(-1)!
    if (second.type !== 'run.finished') throw new Error('Missing final event')
    expect(second.run).toMatchObject({ id: interrupted.run.id, status: 'completed' })
    const next = second.message.parts.find((part) => part.type === 'approval' && part.status === 'waiting')!
    expect(next).toMatchObject({ content: expect.stringContaining('/keep.md') })

    const reply = await respond([{ id: next.id, decision: 'reject' }])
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

    const removed = (await send(id, '读取文件')).at(-1)!
    if (removed.type !== 'run.finished') throw new Error('Missing final event')
    expect(JSON.stringify(removed.message)).not.toContain('测试报告内容')
    expect(removed.message.parts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'tool', name: 'read_file', output: expect.stringContaining('not found') }),
      ])
    )
    expect(JSON.stringify((await send(id, '读取保留文件')).at(-1))).toContain('测试保留内容')
  })

  it('accepts option and free-text answers through respond before showing the next approval', async () => {
    const id = await session()
    await send(id, '测试文件')
    const interrupted = (await send(id, '先询问再删除')).at(-1)!
    if (interrupted.type !== 'run.finished') throw new Error('Missing final event')
    const run = interrupted.run
    expect(run).toMatchObject({ status: 'completed' })
    expect(interrupted.message.parts.some((part) => part.type === 'approval')).toBe(false)
    const part = interrupted.message.parts.find((item) => item.type === 'question')!
    expect(part.status).toBe('waiting')
    const [format, tone] = part.questions
    expect(format.options).toEqual(['Markdown', '纯文本'])

    await app.close()
    await openApp()
    const history = (await request(app.getHttpServer()).get(`/ai/chat/sessions/${id}/messages`)).body.data
    expect(history.latestRun).toMatchObject({ id: run.id })
    expect(history.latestRun).not.toHaveProperty('interrupt')

    const path = `/ai/chat/sessions/${id}/runs/${run.id}`
    const replay = await request(app.getHttpServer()).post(`${path}/resume`)
    expect(parseEvents(replay.text)).toEqual([
      expect.objectContaining({
        type: 'run.finished',
        run: expect.objectContaining({ id: run.id, status: 'completed' }),
        message: interrupted.message,
      }),
    ])
    expect(replay.text).not.toContain('"interrupt":')
    const respond = (data: object) => request(app.getHttpServer()).post(`${path}/respond`).send(data)
    const selected = { id: format.id, content: 'Markdown' }
    const custom = { id: tone.id, content: '口语化' }
    expect((await respond({ decisions: [{ id: part.id, decision: 'approve' }] })).body.code).not.toBe(200)
    expect((await respond({ answers: [selected] })).body.code).not.toBe(200)
    expect((await respond({ answers: [selected, selected] })).body.code).not.toBe(200)
    expect((await respond({ answers: [selected, { ...custom, content: '  ' }] })).body.code).not.toBe(200)
    const reply = await respond({ answers: [custom, selected] })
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
    expect((await respond({ answers: [selected, custom] })).body.code).not.toBe(200)
    const approval = next.message.parts.find((item) => item.type === 'approval')!
    const approved = await respond({ decisions: [{ id: approval.id, decision: 'approve' }] })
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
    await send(id, '测试批量文件')
    const first = (await send(id, '并行删除')).at(-1)!
    if (first.type !== 'run.finished') throw new Error('Missing final event')

    // 同一轮出现两个待确认调用，只保留第一个，另一个不再触发中断
    expect(first.run).toMatchObject({ status: 'completed' })
    const waiting = first.message.parts.filter((part) => part.type === 'approval')
    expect(waiting).toHaveLength(1)
    expect(waiting[0]).toMatchObject({ status: 'waiting', content: expect.stringContaining('/report.md') })
    expect(first.message.parts.some((part) => part.type === 'tool' && part.name === 'delete')).toBe(false)
    expect(provider.calls.at(-1)?.parallelToolCalls).toBeUndefined()

    const approved = await request(app.getHttpServer())
      .post(`/ai/chat/sessions/${id}/runs/${first.run.id}/respond`)
      .send({ decisions: [{ id: waiting[0].id, decision: 'approve' }] })
    const final = parseEvents(approved.text).at(-1)!
    if (final.type !== 'run.finished') throw new Error('Missing final event')
    expect(final.run.status).toBe('completed')
    expect(
      final.message.parts.some(
        (part) => (part.type === 'approval' || part.type === 'question') && part.status === 'waiting'
      )
    ).toBe(false)
    expect(final.message.parts.filter((part) => part.type === 'tool' && part.name === 'delete')).toHaveLength(1)
    // 被推迟的调用以未执行结果返回给模型，由模型决定是否重新调用
    const toolMessages = provider.calls.at(-1)?.messages.filter((message) => message.role === 'tool') ?? []
    expect(toolMessages.some((message) => message.content.includes('本轮未执行'))).toBe(true)

    expect(JSON.stringify((await send(id, '读取保留文件')).at(-1))).toContain('测试保留内容')
    expect(JSON.stringify((await send(id, '读取文件')).at(-1))).not.toContain('测试报告内容')
  })

  it('defers writes sent in the same model response as a pending approval', async () => {
    const id = await session()
    await send(id, '测试文件')
    const { interrupted, parts, path } = await waitForApproval(id, '并行删除和写入')
    expect(parts).toMatchObject([{ status: 'waiting', content: expect.stringContaining('/report.md') }])
    expect(interrupted.message.parts.some((part) => part.type === 'tool' && part.name === 'write_file')).toBe(false)

    const reply = await request(app.getHttpServer())
      .post(`${path}/respond`)
      .send({ decisions: [{ id: parts[0].id, decision: 'approve' }] })
    expect(parseEvents(reply.text).at(-1)).toMatchObject({ type: 'run.finished', run: { status: 'completed' } })
    expect((await send(id, '读取保留文件')).at(-1)).toMatchObject({
      message: {
        parts: expect.arrayContaining([
          expect.objectContaining({ type: 'tool', name: 'read_file', output: expect.stringContaining('not found') }),
        ]),
      },
    })
  })

  it('blocks new runs while interrupted and can cancel the approval without deleting the file', async () => {
    const id = await session()
    const previous = (await send(id, '测试文件')).at(-1)!
    if (previous.type !== 'run.finished') throw new Error('Missing final event')
    const { interrupted, parts, path } = await waitForApproval(id)
    await expect(db.getRepository(AiChatRun).update(previous.run.id, { status: 'running' })).rejects.toMatchObject({
      constraint: 'uq_ai_chat_run_running',
    })
    const blocked = await request(app.getHttpServer()).post(`/ai/chat/sessions/${id}/runs`).send({
      modelId: 'test-model',
      message: '你好',
      clientRequestId: crypto.randomUUID(),
    })
    expect(blocked.body.code).not.toBe(200)
    const retry = await request(app.getHttpServer()).post(`${path}/retry`).send({
      modelId: 'test-model',
      clientRequestId: crypto.randomUUID(),
    })
    expect(retry.body.message).toContain('待处理的中断')
    expect((await request(app.getHttpServer()).delete(`/ai/chat/sessions/${id}`)).body.code).not.toBe(200)

    const cancelled = await request(app.getHttpServer()).post(`${path}/cancel`)
    expect(cancelled.body.data).toMatchObject({ id: interrupted.run.id, status: 'cancelled' })
    expect(cancelled.body.data).not.toHaveProperty('interrupt')
    const replay = parseEvents((await request(app.getHttpServer()).post(`${path}/resume`)).text)[0]
    if (replay.type !== 'run.finished') throw new Error('Missing final event')
    expect(replay.message.status).toBe('cancelled')
    expect(replay.message.parts).toContainEqual(expect.objectContaining({ id: parts[0].id, status: 'cancelled' }))
    const stale = await request(app.getHttpServer())
      .post(`${path}/respond`)
      .send({
        decisions: [{ id: parts[0].id, decision: 'approve' }],
      })
    expect(stale.body.code).not.toBe(200)
    expect(JSON.stringify((await send(id, '读取文件')).at(-1))).toContain('测试报告内容')
  })

  it('honors a cancellation received as an approval interrupt is saved', async () => {
    const id = await session()
    await send(id, '测试文件')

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
    expect(JSON.stringify((await send(id, '读取文件')).at(-1))).toContain('测试报告内容')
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
    await stream.finish(prepared.value.run, 'cancelled', null, null, [])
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
