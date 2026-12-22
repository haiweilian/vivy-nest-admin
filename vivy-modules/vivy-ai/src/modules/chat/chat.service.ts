import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DateUtils, ServiceException } from '@vivy/core'
import type { ToolApprovalDecision } from 'langchain'
import { nanoid } from 'nanoid'
import { paginate } from 'nestjs-typeorm-paginate'
import { DataSource, EntityManager, FindOneOptions, IsNull, Not, Repository } from 'typeorm'
import { ChatModelService } from '../chat-model/chat-model.service.js'
import { ChatModelProvider } from '../chat-model/chat-model.types.js'
import type { AiChatModel } from '../chat-model/entities/ai-chat-model.entity.js'
import type {
  ApprovalChatRunDto,
  ListChatSessionDto,
  QuestionChatRunDto,
  RetryChatRunDto,
  SendChatRunDto,
  UpdateChatSessionDto,
} from './dto/chat.dto.js'
import { AiChatMessage } from './entities/ai-chat-message.entity.js'
import { AiChatRun } from './entities/ai-chat-run.entity.js'
import { AiChatSession } from './entities/ai-chat-session.entity.js'
import { finishAgentParts, pendingInteraction } from './runtime/helpers.js'

export interface PreparedChatRun {
  run: AiChatRun
  userMessage: AiChatMessage
  assistantMessage: AiChatMessage
  modelConfig: AiChatModel
  interaction?: NonNullable<AiChatRun['interrupt']> & { decision: ToolApprovalDecision }
}

/** AI会话与运行记录读写，不负责执行 */
@Injectable()
export class ChatService {
  constructor(
    private dataSource: DataSource,
    private modelService: ChatModelService,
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

  /** 执行或中断未处理时拒绝删除，停止后保留历史并软删除 */
  async delete(userId: string, id: string) {
    await this.dataSource.transaction(async (manager) => {
      const session = await this.owned(userId, id, manager, true)
      if (
        await manager.existsBy(AiChatRun, [
          { sessionId: id, status: 'running' },
          { sessionId: id, interrupt: Not(IsNull()) },
        ])
      ) {
        throw new ServiceException('请先停止当前回复，再删除会话')
      }
      session.deleted = true
      await manager.save(session)
    })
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
    data: SendChatRunDto | RetryChatRunDto
  ): Promise<PreparedChatRun | { existingRunId: string }> {
    return this.dataSource.transaction(async (manager) => {
      // 先取会话行锁，同一会话的发送与重试在这里串行。
      const session = await this.owned(userId, sessionId, manager, true)

      // 首帧可能在运行落库后丢失。同一提交优先接回，再检查是否能创建新运行。
      const existing = await manager.findOneBy(AiChatRun, { sessionId, clientRequestId: data.clientRequestId })
      if (existing) {
        const retryOf = data.action === 'retry' ? data.runId : null
        if (existing.modelId !== data.modelId || existing.retryOf !== retryOf) {
          throw new ServiceException('请求标识已用于其他提交')
        }

        // 发送的原文已保存在原用户消息中，重试则按来源运行校验。
        if (data.action === 'send') {
          const original = await manager.findOneByOrFail(AiChatMessage, { id: existing.userMessageId, sessionId })
          const part = original.parts[0]
          if (part?.type !== 'text' || part.text !== data.message) throw new ServiceException('请求标识已用于其他提交')
        }
        return { existingRunId: existing.id }
      }

      // 同一会话有正在执行的回复或未处理的中断时，拦截发送和重试。
      if (
        await manager.existsBy(AiChatRun, [
          { sessionId, status: 'running' },
          { sessionId, interrupt: Not(IsNull()) },
        ])
      ) {
        throw new ServiceException('当前会话还有正在执行的回复或待处理的中断，请先处理或停止')
      }

      // 模型配置只在执行前读取一次，后续执行使用该快照。
      const modelConfig = await this.modelService.find(data.modelId)
      if (modelConfig.status !== '0') {
        throw new ServiceException('模型已停用，请选择其他模型')
      }
      if (!Object.values(ChatModelProvider).includes(modelConfig.provider)) {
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
      if (data.action === 'retry') {
        // 重试：目标必须是最新的失败或停止尝试，复用它的用户消息与起点。
        const latest = await this.latest(manager, sessionId)
        if (!latest || latest.id !== data.runId || !['failed', 'cancelled'].includes(latest.status)) {
          throw new ServiceException('仅可重试最近失败或停止的回复')
        }
        baseCheckpointId = latest.baseCheckpointId
        userMessage = await manager.findOneByOrFail(AiChatMessage, { id: latest.userMessageId })
      } else {
        // 新消息：落用户消息作为本轮输入；首条消息顺便截断成会话标题。
        const { message } = data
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
          retryOf: data.action === 'retry' ? data.runId : null,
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
      session.lastMessageAt = DateUtils.formatDateTime()
      await manager.save(session)

      return {
        run,
        userMessage,
        assistantMessage,
        modelConfig,
      }
    })
  }

  /** 执行中记录停止请求，中断后直接收尾 */
  async cancel(userId: string, sessionId: string, id: string) {
    return this.dataSource.transaction(async (manager) => {
      // 校验会话属主并取会话行锁，避免与用户提交或流式收尾同时改状态。
      const session = await this.owned(userId, sessionId, manager, true)
      const run = await manager
        .createQueryBuilder(AiChatRun, 'run')
        .addSelect('run.interrupt')
        .where({ id, sessionId })
        .getOne()
      if (!run) throw new ServiceException('运行不存在')

      // 执行中先记录停止请求，由流服务中止并保存最终回复。
      if (run.status === 'running') {
        run.cancelRequestedAt = DateUtils.formatDateTime()
        await manager.save(run)
      }

      // 取消中断，关闭待处理内容，并同步运行、助手消息和会话时间。
      else if (run.interrupt) {
        const message = await manager.findOneByOrFail(AiChatMessage, { id: run.assistantMessageId })
        run.status = 'cancelled'
        run.finishedAt = run.cancelRequestedAt = DateUtils.formatDateTime()
        run.interrupt = null
        message.status = 'cancelled'
        message.parts = finishAgentParts(message.parts, 'cancelled', run.finishedAt)
        session.lastMessageAt = run.finishedAt

        await manager.save(message)
        await manager.save(session)
        await manager.save(run)
      }

      const { interrupt, ...result } = run
      return result
    })
  }

  /** 校验属主与运行归属，续流只允许接本会话的运行 */
  async resume(userId: string, sessionId: string, id: string) {
    await this.owned(userId, sessionId)
    const run = await this.runRepository.findOneBy({ id, sessionId })
    if (!run) throw new ServiceException('运行不存在')
    return run
  }

  /** 在同一会话锁内处理当前中断，防止重复提交或覆盖停止状态 */
  async interaction(
    userId: string,
    sessionId: string,
    data: ApprovalChatRunDto | QuestionChatRunDto
  ): Promise<PreparedChatRun> {
    return this.dataSource.transaction(async (manager) => {
      // 校验会话属主并取会话行锁，读取当前中断现场。
      await this.owned(userId, sessionId, manager, true)
      const run = await manager
        .createQueryBuilder(AiChatRun, 'run')
        .addSelect('run.interrupt')
        .where({ id: data.runId, sessionId })
        .getOne()
      if (!run) throw new ServiceException('运行不存在')
      if (!run.interrupt) throw new ServiceException('当前运行没有待处理的中断')

      // 从原助手消息匹配当前中断，保存用户结果并构造中间件需要的决定。
      const assistantMessage = await manager.findOneByOrFail(AiChatMessage, { id: run.assistantMessageId })
      const pending = pendingInteraction(assistantMessage.parts)
      let decision: ToolApprovalDecision

      // 处理审批中断
      if (data.action === 'approval' && pending?.type === 'approval') {
        if (data.decision.id !== pending.id) throw new ServiceException('待审批内容已变更，请重新加载')
        pending.status = data.decision.value
        decision = { type: data.decision.value === 'approved' ? 'approve' : 'reject' }
      }
      // 处理问题中断
      else if (data.action === 'question' && pending?.type === 'question') {
        const answers = new Map(data.answers.map(({ id, content }) => [id, content]))
        if (answers.size !== pending.questions.length || answers.size !== data.answers.length) {
          throw new ServiceException('请逐一回答当前的全部问题')
        }

        const submitted = pending.questions.map(({ id }) => {
          const content = answers.get(id)
          if (!content) throw new ServiceException('待回答问题已变更，请重新加载')
          return { id, content: content.trim() }
        })

        pending.answers = submitted
        pending.status = 'answered'
        decision = {
          type: 'respond',
          message: JSON.stringify(
            pending.questions.map(({ content }, index) => ({ question: content, answer: submitted[index].content }))
          ),
        }
      } else {
        throw new ServiceException('待处理的中断已变更，请重新加载')
      }

      // 读取原运行的模型和用户消息，保留中断现场与决定供流服务续跑。
      if (!run.modelId) throw new ServiceException('运行模型不存在')
      const modelConfig = await this.modelService.find(run.modelId)
      const userMessage = await manager.findOneByOrFail(AiChatMessage, { id: run.userMessageId })
      const interaction = { ...run.interrupt, decision }

      // 同一事务保存决定、清空中断现场，并恢复原运行和助手消息的执行状态。
      run.status = 'running'
      run.finishedAt = null
      run.interrupt = null
      assistantMessage.status = 'streaming'
      await manager.save(assistantMessage)
      const { interrupt, ...result } = await manager.save(run)
      return { run: result, userMessage, assistantMessage, modelConfig, interaction }
    })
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
