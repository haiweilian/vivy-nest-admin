import { Global, Logger, Module, NotFoundException, RequestTimeoutException } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { getRedisConnectionToken } from '@nestjs-modules/ioredis'
import { CoreModule, NotRoleException, ServiceException, ValidatorException } from '@vivy-common/core'
import { SecurityModule, TokenService } from '@vivy-common/security'
import request from 'supertest'
import { Repository } from 'typeorm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { McpModule } from '../src/modules/mcp/mcp.module.js'
import { SysLoginLog } from '../src/modules/monitor/login-log/entities/sys-login-log.entity.js'
import { SysOperLog } from '../src/modules/monitor/oper-log/entities/sys-oper-log.entity.js'

@Global()
@Module({
  providers: [{ provide: getRedisConnectionToken(), useValue: {} }],
  exports: [getRedisConnectionToken()],
})
class TestRedisModule {}

describe('Vivy System 日志 MCP 工具', () => {
  let app: INestApplication
  const createTime = '2026-12-05 09:00:00'
  const operLog = { operId: 1, title: '岗位管理', operName: 'admin', operStatus: '0', createTime }
  const loginLog = { loginId: 2, loginName: 'admin', loginStatus: '1', createTime }
  const operRepository = {
    find: vi.fn().mockResolvedValue([{ ...operLog, requestParam: '请求参数', requestResult: '响应内容' }]),
    count: vi.fn().mockResolvedValue(2),
  }
  const loginRepository = {
    find: vi.fn().mockResolvedValue([{ ...loginLog, userAgent: 'Mozilla/5.0' }]),
    count: vi.fn().mockResolvedValue(1),
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [CoreModule.forRoot(), SecurityModule.forRoot(), TestRedisModule, McpModule],
    })
      .overrideProvider(getRepositoryToken(SysOperLog))
      .useValue(Object.assign(Object.create(Repository.prototype), operRepository))
      .overrideProvider(getRepositoryToken(SysLoginLog))
      .useValue(Object.assign(Object.create(Repository.prototype), loginRepository))
      .overrideProvider(TokenService)
      .useValue({
        getToken: (req: { get(name: string): string | undefined }) => req.get('Authorization')?.replace('Bearer ', ''),
        parseToken: () => ({ sub: '1' }),
        getLoginUser: async (permission: string) => ({ permissions: [permission] }),
        verifyTokenExpire: async () => {},
      })
      .compile()

    app = module.createNestApplication()
    app.useLogger(false)
    await app.init()
  })

  afterAll(async () => {
    await app?.close()
  })

  function mcp(
    method: string,
    params: { name: string; arguments: Record<string, unknown> } | undefined,
    token?: string
  ) {
    const req = request(app.getHttpServer())
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('MCP-Protocol-Version', '2026-07-28')
      .set('MCP-Method', method)
    if (token) req.set('Authorization', `Bearer ${token}`)
    if (params) req.set('MCP-Name', params.name)
    return req
      .send({
        jsonrpc: '2.0',
        id: 1,
        method,
        params: {
          ...params,
          _meta: {
            'io.modelcontextprotocol/protocolVersion': '2026-07-28',
            'io.modelcontextprotocol/clientCapabilities': {},
          },
        },
      })
      .expect((response) => expect(response.status, response.text).toBe(200))
  }

  it('发布两个业务模块的日志查询工具及其中文标题', async () => {
    const { body } = await mcp('tools/list', undefined, 'monitor:operlog:list')
    expect(body.result.tools).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'list_oper_logs', annotations: { title: '查询操作日志', readOnlyHint: true } }),
        expect.objectContaining({
          name: 'list_login_logs',
          annotations: { title: '查询登录日志', readOnlyHint: true },
        }),
      ])
    )
  })

  it('按过滤条件和分页查询操作日志，返回摘要和总数', async () => {
    const { body } = await mcp(
      'tools/call',
      { name: 'list_oper_logs', arguments: { operStatus: '0', page: 2, limit: 1 } },
      'monitor:operlog:list'
    )
    expect(JSON.parse(body.result.content[0].text)).toMatchObject({ items: [operLog], meta: { totalItems: 2 } })
    expect(body.result.content[0].text).not.toMatch(/requestParam|requestResult/)
    expect(operRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 1, take: 1, where: expect.objectContaining({ operStatus: '0' }) })
    )
  })

  it('按状态查询登录日志并使用默认分页', async () => {
    const { body } = await mcp(
      'tools/call',
      { name: 'list_login_logs', arguments: { loginStatus: '1' } },
      'monitor:loginlog:list'
    )
    expect(JSON.parse(body.result.content[0].text)).toMatchObject({ items: [loginLog], meta: { totalItems: 1 } })
    expect(body.result.content[0].text).not.toContain('userAgent')
    expect(loginRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 10, where: expect.objectContaining({ loginStatus: '1' }) })
    )
  })

  it('拒绝缺少对应日志列表权限的工具调用', async () => {
    const log = vi.spyOn(Logger.prototype, 'error')
    const message = '没有访问权限，请联系管理员授权'
    const { body: http } = await request(app.getHttpServer())
      .get('/oper-logs')
      .set('Authorization', 'Bearer monitor:loginlog:list')
      .expect(200)
    const { body: tool } = await mcp('tools/call', { name: 'list_oper_logs', arguments: {} }, 'monitor:loginlog:list')

    expect(http).toEqual({ code: 403, message, data: null })
    expect(tool.result).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: message }],
    })
    expect(log).toHaveBeenCalledWith({ url: '/mcp', message: '权限码校验失败：monitor:operlog:list' })
    expect(operRepository.find).not.toHaveBeenCalled()
  })

  it.each([
    { error: new NotRoleException('管理员'), code: 403, message: '没有访问权限，请联系管理员授权' },
    { error: new ValidatorException('日期范围不正确'), code: 400, message: '日期范围不正确' },
    { error: new ServiceException('日志归档中'), code: 400, message: '日志归档中' },
    { error: new NotFoundException('日志不存在'), code: 404, message: '请求资源不存在，请稍后重试' },
    { error: new RequestTimeoutException(), code: 408, message: '请求超时，请稍后重试' },
    { error: new Error('数据库连接失败'), code: 500, message: '服务异常，请稍后重试' },
  ])('HTTP 和 MCP 共用错误提示 $message', async ({ error, code, message }) => {
    operRepository.find.mockRejectedValueOnce(error).mockRejectedValueOnce(error)
    const { body: http } = await request(app.getHttpServer())
      .get('/oper-logs')
      .set('Authorization', 'Bearer monitor:operlog:list')
      .expect(200)
    const { body: tool } = await mcp('tools/call', { name: 'list_oper_logs', arguments: {} }, 'monitor:operlog:list')

    expect(http).toEqual({ code, message, data: null })
    expect(tool.result).toMatchObject({ isError: true, content: [{ type: 'text', text: message }] })
  })

  it('拒绝未登录的 MCP 请求', async () => {
    const { body } = await mcp('tools/list', undefined)
    expect(body).toMatchObject({ code: 401, message: '令牌不能为空' })
  })
})
