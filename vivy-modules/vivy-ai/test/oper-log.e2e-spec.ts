import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { Body, Controller, Post } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { RedisModule } from '@nestjs-modules/ioredis'
import { ApiModule, OperLogApi } from '@vivy/api'
import { ConfigModule, ConfigService } from '@vivy/config'
import { AjaxResult, BaseStatusEnum, CoreModule, SysLoginUser, SysUser } from '@vivy/core'
import { Log, OperType, type OperLogDto } from '@vivy/logger'
import { Public, SecurityModule, TokenService } from '@vivy/security'
import type { SecurityOptions } from '@vivy/security'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { OperLogInternalController } from '../../vivy-system/src/modules/monitor/oper-log/oper-log-internal.controller.js'
import { OperLogService } from '../../vivy-system/src/modules/monitor/oper-log/oper-log.service.js'
import { BaseModule } from '../src/base/base.module.js'
import { testConfig } from './config/config.js'

const redisUrl = testConfig.redisUrl
const tokens: string[] = []
const operLog = {
  title: 'AI知识库文档',
  operType: OperType.INSERT,
  operName: 'ai-oper-log-tester',
  operMethod: 'KnowledgeController.add()',
  operIp: '127.0.0.1',
  operLocation: '中国 广东 深圳',
  operStatus: BaseStatusEnum.NORMAL,
  requestUrl: '/ai/knowledge/documents',
  requestMethod: 'POST',
  requestParam: '{}',
  requestResult: '{}',
}

/** 用 system 配置签发真实会话，避免创建第二套用户数据 */
@Controller('fixture')
class SessionIssuerController {
  constructor(private tokenService: TokenService) {}

  @Post('login')
  @Public()
  async login() {
    const loginUser = Object.assign(new SysLoginUser(), {
      sysUser: Object.assign(new SysUser(), { userId: 2, userName: 'ai-oper-log-tester' }),
      roles: ['common'],
      permissions: [],
      scopes: [],
    })
    const result = await this.tokenService.createToken(loginUser)
    tokens.push(result.token)
    return result
  }
}

/** AI 侧的转发入口，令牌由调用方带入，模拟拦截器写日志的时机 */
@Controller('fixture')
class LogForwardController {
  constructor(private operLogApi: OperLogApi) {}

  @Post('log')
  @Public()
  add(@Body() data: unknown) {
    return this.operLogApi.add(data as OperLogDto)
  }
}

/** 带操作日志注解的业务接口，走真实的 AI 日志拦截器 */
@Controller('fixture')
class LoggedController {
  @Post('logged')
  @Log({ title: 'AI知识库文档', operType: OperType.INSERT, isSaveRequestData: false, isSaveResponseData: false })
  logged() {
    return AjaxResult.success()
  }
}

describe.skipIf(!redisUrl)('AI 调用系统服务写入操作日志', () => {
  let systemApp: INestApplication
  let aiApp: INestApplication
  let tokenService: TokenService
  let token: string
  let systemPort: number
  const operLogService = { add: vi.fn() }

  /** 两个应用各读自己的配置，共用同一 Redis 实例的会话 */
  async function createSystemApp() {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          cwd: fileURLToPath(new URL('../../vivy-system/src/config', import.meta.url)),
          env: 'development',
        }),
        RedisModule.forRoot({ type: 'single', url: redisUrl }),
        CoreModule.forRoot(),
        SecurityModule.forRootAsync({
          useFactory: (config: ConfigService) => config.get<SecurityOptions>('security'),
          inject: [ConfigService],
        }),
      ],
      controllers: [OperLogInternalController, SessionIssuerController],
      providers: [{ provide: OperLogService, useValue: operLogService }],
    }).compile()

    const app = module.createNestApplication()
    app.useLogger(false)
    await app.listen(0)
    return { app, module }
  }

  async function createAiApp(systemPort: number) {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          cwd: fileURLToPath(new URL('../src/config', import.meta.url)),
          env: 'development',
        }),
        RedisModule.forRoot({ type: 'single', url: redisUrl }),
        CoreModule.forRoot(),
        SecurityModule.forRootAsync({
          useFactory: (config: ConfigService) => config.get<SecurityOptions>('security'),
          inject: [ConfigService],
        }),
        ApiModule,
      ],
      controllers: [LogForwardController],
    }).compile()

    const app = module.createNestApplication()
    app.useLogger(false)
    await app.init()
    module.get(ConfigService).store.set('api.vivy-system', { host: '127.0.0.1', port: systemPort })
    return { app, module }
  }

  beforeAll(async () => {
    operLogService.add.mockResolvedValue(undefined)

    const system = await createSystemApp()
    systemApp = system.app
    tokenService = system.module.get(TokenService)

    const port = (systemApp.getHttpServer().address() as AddressInfo).port
    systemPort = port
    const ai = await createAiApp(port)
    aiApp = ai.app
  })

  beforeEach(async () => {
    operLogService.add.mockClear()
    const response = await request(systemApp.getHttpServer()).post('/fixture/login').send({})
    token = response.body.token
  })

  afterAll(async () => {
    if (tokenService) await Promise.all(tokens.map((value) => tokenService.delLoginUser(value)))
    await aiApp?.close()
    await systemApp?.close()
  })

  it('带登录令牌透传到系统服务并写入日志', async () => {
    const response = await request(aiApp.getHttpServer())
      .post('/fixture/log')
      .auth(token, { type: 'bearer' })
      .send(operLog)

    expect(response.status).toBe(200)
    expect(operLogService.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: operLog.title, operName: operLog.operName, operType: operLog.operType })
    )
  })

  it('拿不到登录令牌时直接报错，不发起匿名请求', async () => {
    const response = await request(aiApp.getHttpServer()).post('/fixture/log').send(operLog)

    expect(response.body.message).toContain('缺少登录令牌')
    expect(operLogService.add).not.toHaveBeenCalled()
  })

  it('系统服务拒绝无效令牌', async () => {
    const response = await request(aiApp.getHttpServer())
      .post('/fixture/log')
      .auth('invalid-token', { type: 'bearer' })
      .send(operLog)

    expect(response.body.code).toBe(401)
    expect(operLogService.add).not.toHaveBeenCalled()
  })

  it('系统服务校验日志字段', async () => {
    const response = await request(aiApp.getHttpServer())
      .post('/fixture/log')
      .auth(token, { type: 'bearer' })
      .send({ ...operLog, title: '' })

    expect(response.body.code).not.toBe(200)
    expect(operLogService.add).not.toHaveBeenCalled()
  })

  it('AI 应用的日志拦截器把操作日志回写系统服务', async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ cwd: fileURLToPath(new URL('../src/config', import.meta.url)), env: 'development' }),
        RedisModule.forRoot({ type: 'single', url: redisUrl }),
        CoreModule.forRoot(),
        SecurityModule.forRootAsync({
          useFactory: (config: ConfigService) => config.get<SecurityOptions>('security'),
          inject: [ConfigService],
        }),
        BaseModule,
      ],
      controllers: [LoggedController],
    }).compile()

    const app = module.createNestApplication()
    app.useLogger(false)
    await app.init()
    module.get(ConfigService).store.set('api.vivy-system', { host: '127.0.0.1', port: systemPort })

    await request(app.getHttpServer()).post('/fixture/logged').auth(token, { type: 'bearer' }).expect(200)
    await vi.waitFor(() =>
      expect(operLogService.add).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'AI知识库文档', operName: 'ai-oper-log-tester', operType: OperType.INSERT })
      )
    )
    await app.close()
  })
})
