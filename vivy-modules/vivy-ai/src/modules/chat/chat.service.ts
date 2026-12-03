import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { ServiceException } from '@vivy-common/core'
import { nanoid } from 'nanoid'
import { paginate } from 'nestjs-typeorm-paginate'
import { DataSource, EntityManager, FindOneOptions, Repository } from 'typeorm'
import type { AiModel } from '../model/entities/ai-model.entity.js'
import { ModelService } from '../model/model.service.js'
import { ModelProvider } from '../model/model.types.js'
import type { CreateChatRunDto, ListChatSessionDto, RetryChatRunDto, UpdateChatSessionDto } from './dto/chat.dto.js'
import { AiChatMessage } from './entities/ai-chat-message.entity.js'
import { AiChatRun } from './entities/ai-chat-run.entity.js'
import { AiChatSession } from './entities/ai-chat-session.entity.js'

export interface PreparedChatRun {
  run: AiChatRun
  userMessage: AiChatMessage
  assistantMessage: AiChatMessage
  modelConfig: AiModel
}

/** AI会话与运行记录读写，不负责执行 */
@Injectable()
export class ChatService {
  constructor(
    private dataSource: DataSource,
    private modelService: ModelService,
    @InjectRepository(AiChatSession) private sessionRepository: Repository<AiChatSession>,
    @InjectRepository(AiChatRun) private runRepository: Repository<AiChatRun>
  ) {}

  /** 查询当前用户会话 */
  async list(userId: string, query: ListChatSessionDto) {
    const builder = this.sessionRepository
      .createQueryBuilder('session')
      .where('session.userId = :userId AND session.deleted = false', { userId })
      .orderBy('session.lastMessageAt', 'DESC', 'NULLS LAST')
      .addOrderBy('session.createTime', 'DESC')
    if (query.search) builder.andWhere('session.title ILIKE :search', { search: `%${query.search}%` })
    return paginate(builder, { page: query.page, limit: query.limit })
  }

  /** 新建个人会话 */
  async add(userId: string) {
    const session = this.sessionRepository.create({ id: nanoid(), userId, title: '新对话' })
    return this.sessionRepository.save(session)
  }

  /**
   * 每个按ID入口均校验真实属主
   * lock 为真时锁住会话行，让同会话的并发请求在这里排队，需在事务内调用
   */
  async owned(userId: string, id: string, manager?: EntityManager, lock = false) {
    const repository = manager?.getRepository(AiChatSession) || this.sessionRepository
    const options: FindOneOptions<AiChatSession> = { where: { id, userId, deleted: false } }
    if (lock) options.lock = { mode: 'pessimistic_write' }

    const session = await repository.findOne(options)
    if (!session) throw new ServiceException('会话不存在或没有访问权限')
    return session
  }

  /** 原行重命名 */
  async update(userId: string, id: string, data: UpdateChatSessionDto) {
    const session = await this.owned(userId, id)
    session.title = data.title.trim()
    return this.sessionRepository.save(session)
  }

  /** 运行中拒绝删除，停止后保留历史并软删除 */
  async delete(userId: string, id: string) {
    const session = await this.owned(userId, id)
    if (await this.runRepository.existsBy({ sessionId: id, status: 'running' })) {
      throw new ServiceException('请先停止当前回复，再删除会话')
    }
    session.deleted = true
    await this.sessionRepository.save(session)
  }

  /** 运行模型目录与管理权限分开，只提供启用模型的展示信息 */
  async models() {
    const { items } = await this.modelService.list({ status: '0', page: 1, limit: 10 })
    return items.map((item) => ({
      id: item.id,
      provider: item.provider,
      vendor: item.vendor,
      modelName: item.modelName,
      modelCode: item.modelCode,
    }))
  }

  /** 保存本轮消息和运行记录，事务完成后再调用模型 */
  async prepare(
    userId: string,
    sessionId: string,
    data: CreateChatRunDto | RetryChatRunDto,
    retryOf?: string
  ): Promise<PreparedChatRun> {
    return this.dataSource.transaction(async (manager) => {
      // 先取会话行锁，同一会话的发送与重试在这里串行。
      const session = await this.owned(userId, sessionId, manager, true)

      // 一个会话同时只允许一个运行，避免并发写入。
      if (await manager.existsBy(AiChatRun, { sessionId, status: 'running' })) {
        throw new ServiceException('当前会话正在回复，请等待结束或先停止')
      }

      // 模型配置只在执行前读取一次，后续执行使用该快照。
      const modelConfig = await this.modelService.find(data.modelId)
      if (modelConfig.status !== '0') {
        throw new ServiceException('模型已停用，请选择其他模型')
      }
      if (!Object.values(ModelProvider).includes(modelConfig.provider)) {
        throw new ServiceException('模型适配器不受支持')
      }

      // 本轮运行标识。
      const id = nanoid()

      // 取会话内最大序号，本轮消息从这里继续编号。
      const lastMessage = await manager.findOne(AiChatMessage, {
        where: { sessionId },
        order: { sequence: 'DESC' },
      })
      let sequence = (lastMessage?.sequence || 0) + 1

      let userMessage: AiChatMessage
      let baseCheckpointId = session.checkpointId
      if (retryOf) {
        // 重试：目标必须是最新的失败或停止尝试，复用它的用户消息与起点。
        const latest = await this.latest(manager, sessionId)
        if (!latest || latest.id !== retryOf || !['failed', 'cancelled'].includes(latest.status)) {
          throw new ServiceException('仅可重试最近失败或停止的回复')
        }
        baseCheckpointId = latest.baseCheckpointId
        userMessage = await manager.findOneByOrFail(AiChatMessage, { id: latest.userMessageId })
      } else {
        // 新消息：落用户消息作为本轮输入；首条消息顺便截断成会话标题。
        const message = (data as CreateChatRunDto).message
        userMessage = await manager.save(
          AiChatMessage,
          manager.create(AiChatMessage, {
            id: nanoid(),
            sessionId,
            runId: id,
            role: 'user',
            sequence: sequence++,
            status: 'complete',
            parts: [{ id: nanoid(), type: 'text', text: message }],
            error: null,
          })
        )
        if (session.title === '新对话') session.title = message.trim().slice(0, 40)
      }

      // 助手占位：ID 先定，流式增量和终态都写这一条。
      const assistantMessage = await manager.save(
        AiChatMessage,
        manager.create(AiChatMessage, {
          id: nanoid(),
          sessionId,
          runId: id,
          role: 'assistant',
          sequence,
          status: 'streaming',
          parts: [],
          error: null,
        })
      )

      // 运行记录：状态、幂等ID、冻结上下文和本轮起点检查点。
      const run = await manager.save(
        AiChatRun,
        manager.create(AiChatRun, {
          id,
          sessionId,
          clientRequestId: data.clientRequestId,
          modelId: data.modelId,
          userMessageId: userMessage.id,
          assistantMessageId: assistantMessage.id,
          retryOf: retryOf || null,
          status: 'running',
          context: { userId, sessionId, runId: id },
          baseCheckpointId,
          cancelRequestedAt: null,
          finishedAt: null,
          error: null,
          usage: null,
        })
      )

      // 会话：更新最后消息时间用于列表排序。
      session.lastMessageAt = new Date().toISOString()
      await manager.save(session)

      return {
        run,
        userMessage,
        assistantMessage,
        modelConfig,
      }
    })
  }

  /** 校验属主并记录停止请求，执行器由控制器直接中止 */
  async cancel(userId: string, sessionId: string, id: string) {
    await this.owned(userId, sessionId)
    const run = await this.runRepository.findOneBy({ id, sessionId })
    if (!run) throw new ServiceException('运行不存在')
    if (run.status === 'running') {
      run.cancelRequestedAt = new Date().toISOString()
      await this.runRepository.save(run)
    }
    return run
  }

  /** 校验属主与运行归属，续流只允许接本会话的运行 */
  async resume(userId: string, sessionId: string, id: string) {
    await this.owned(userId, sessionId)
    const run = await this.runRepository.findOneBy({ id, sessionId })
    if (!run) throw new ServiceException('运行不存在')
    return run
  }

  /** 有序读取历史与最近尝试 */
  async history(userId: string, sessionId: string) {
    const session = await this.owned(userId, sessionId)
    const messages = await this.dataSource.getRepository(AiChatMessage).find({
      where: { sessionId },
      order: { sequence: 'ASC' },
    })
    const latest = await this.latest(this.dataSource.manager, sessionId)
    return { session, messages, latestRun: latest }
  }

  /** 按助手消息序号读取最近尝试，重试与历史使用同一排序 */
  private latest(manager: EntityManager, sessionId: string) {
    return manager
      .createQueryBuilder(AiChatRun, 'run')
      .innerJoin(AiChatMessage, 'message', 'message.id = run.assistantMessageId')
      .where('run.sessionId = :sessionId', { sessionId })
      .orderBy('message.sequence', 'DESC')
      .getOne()
  }
}
