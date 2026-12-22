import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DateUtils, ServiceException } from '@vivy/core'
import type { Pagination } from 'nestjs-typeorm-paginate'
import type { Repository } from 'typeorm'
import { AiChatRun } from '../chat/entities/ai-chat-run.entity.js'
import { AiChatSession } from '../chat/entities/ai-chat-session.entity.js'
import { AiChatModel } from '../chat-model/entities/ai-chat-model.entity.js'
import type {
  ChatStatisticsModelOption,
  ChatStatisticsModelUsage,
  ChatStatisticsOverview,
  ChatStatisticsSession,
  ChatStatisticsSessionModel,
} from './chat-statistics.types.js'
import type { ChatStatisticsQueryDto } from './dto/chat-statistics.dto.js'

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_RANGE_DAYS = 180
const TOKEN_VALUE_PATTERN = '^[0-9]+(\\.[0-9]+)?$'

/** 读取 JSON 中合法数值 Token 的表达式 */
function tokenValue(key: string) {
  return `(CASE WHEN jsonb_typeof(run.usage) = 'object' AND (run.usage ->> '${key}') ~ '${TOKEN_VALUE_PATTERN}' THEN (run.usage ->> '${key}')::numeric ELSE 0 END)`
}

const INPUT_TOKENS = `COALESCE(SUM(${tokenValue('inputTokens')}), 0)`
const OUTPUT_TOKENS = `COALESCE(SUM(${tokenValue('outputTokens')}), 0)`
const TOTAL_TOKENS = `COALESCE(SUM(CASE WHEN jsonb_typeof(run.usage) = 'object' AND (run.usage ->> 'totalTokens') ~ '${TOKEN_VALUE_PATTERN}' THEN (run.usage ->> 'totalTokens')::numeric ELSE ${tokenValue('inputTokens')} + ${tokenValue('outputTokens')} END), 0)`
const AVG_DURATION_MS = `AVG(CASE WHEN run.status = 'completed' AND run.finished_at IS NOT NULL THEN EXTRACT(EPOCH FROM (run.finished_at - run.create_time)) * 1000 END)`

interface RawSessionRow {
  sessionId: string
  title: string
  userId: string
  completedRuns: string | number
  failedRuns: string | number
  cancelledRuns: string | number
  inputTokens: string | number
  outputTokens: string | number
  totalTokens: string | number
  avgDurationMs: string | number | null
  lastActiveAt: unknown
}

interface RawModelUsageRow {
  sessionId?: string
  modelId: string | null
  modelName: string | null
  inputTokens: string | number
  outputTokens: string | number
  totalTokens: string | number
}

/** 严格解析 yyyy-MM-dd HH:mm:ss */
function parseDateTime(value: string) {
  const [datePart, timePart] = value.split(' ')
  const [year, month, day] = datePart.split('-').map(Number)
  const [hour, minute, second] = timePart.split(':').map(Number)
  const date = new Date(year, month - 1, day, hour, minute, second, 0)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute ||
    date.getSeconds() !== second
  ) {
    throw new ServiceException('统计时间无效')
  }
  return date
}

function toNumber(value: unknown) {
  const number = Number(value ?? 0)
  return Number.isFinite(number) ? number : 0
}

function toDateTime(value: unknown): string | null {
  if (!value) return null
  if (value instanceof Date) return DateUtils.formatDateTime(value)
  if (typeof value === 'string') {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : DateUtils.formatDateTime(date)
  }
  return null
}

function toSuccessRate(completed: number, failed: number, cancelled: number): number | null {
  const finished = completed + failed + cancelled
  return finished ? Math.round((completed / finished) * 10000) / 10000 : null
}

/**
 * 智能体统计
 */
@Injectable()
export class ChatStatisticsService {
  constructor(
    @InjectRepository(AiChatRun)
    private runRepository: Repository<AiChatRun>,
    @InjectRepository(AiChatModel)
    private modelRepository: Repository<AiChatModel>
  ) {}

  /**
   * 统计概览
   * @param query 筛选条件
   * @returns 指标卡汇总
   */
  async overview(query: ChatStatisticsQueryDto): Promise<ChatStatisticsOverview> {
    const builder = await this.runQuery(query)
    const row = await builder
      .select('COUNT(DISTINCT run.session_id)', 'sessionCount')
      .addSelect("SUM(CASE WHEN run.status = 'completed' THEN 1 ELSE 0 END)", 'completedRuns')
      .addSelect("SUM(CASE WHEN run.status = 'failed' THEN 1 ELSE 0 END)", 'failedRuns')
      .addSelect("SUM(CASE WHEN run.status = 'cancelled' THEN 1 ELSE 0 END)", 'cancelledRuns')
      .addSelect(INPUT_TOKENS, 'inputTokens')
      .addSelect(OUTPUT_TOKENS, 'outputTokens')
      .addSelect(TOTAL_TOKENS, 'totalTokens')
      .addSelect(AVG_DURATION_MS, 'avgDurationMs')
      .getRawOne<Record<string, unknown>>()

    const modelRows = await this.modelUsageRows(query)
    const modelTokens: ChatStatisticsModelUsage[] = modelRows
      .map((item) => ({
        modelId: item.modelId ? String(item.modelId) : '',
        modelName: String(item.modelName ?? item.modelId ?? '未知模型'),
        inputTokens: toNumber(item.inputTokens),
        outputTokens: toNumber(item.outputTokens),
        totalTokens: toNumber(item.totalTokens),
      }))
      .sort((a, b) => b.totalTokens - a.totalTokens || a.modelId.localeCompare(b.modelId))

    const completedRuns = toNumber(row?.completedRuns)
    const failedRuns = toNumber(row?.failedRuns)
    const cancelledRuns = toNumber(row?.cancelledRuns)
    return {
      sessionCount: toNumber(row?.sessionCount),
      completedRuns,
      failedRuns,
      cancelledRuns,
      successRate: toSuccessRate(completedRuns, failedRuns, cancelledRuns),
      inputTokens: toNumber(row?.inputTokens),
      outputTokens: toNumber(row?.outputTokens),
      totalTokens: toNumber(row?.totalTokens),
      modelTokens,
      avgDurationMs: row?.avgDurationMs == null ? null : Math.round(toNumber(row.avgDurationMs)),
    }
  }

  /**
   * 会话统计列表
   * @param query 筛选与分页条件
   * @returns 会话统计分页
   */
  async sessions(query: ChatStatisticsQueryDto): Promise<Pagination<ChatStatisticsSession>> {
    const base = await this.runQuery(query)
    const page = query.page || 1
    const limit = query.limit || 10

    const totalRow = await base
      .clone()
      .select('COUNT(DISTINCT run.session_id)', 'total')
      .getRawOne<{ total?: string }>()
    const totalItems = toNumber(totalRow?.total)

    let rows: RawSessionRow[] = []
    if (totalItems > 0) {
      rows = await base
        .clone()
        .select('session.id', 'sessionId')
        .addSelect('session.title', 'title')
        .addSelect('session.user_id', 'userId')
        .addSelect("SUM(CASE WHEN run.status = 'completed' THEN 1 ELSE 0 END)", 'completedRuns')
        .addSelect("SUM(CASE WHEN run.status = 'failed' THEN 1 ELSE 0 END)", 'failedRuns')
        .addSelect("SUM(CASE WHEN run.status = 'cancelled' THEN 1 ELSE 0 END)", 'cancelledRuns')
        .addSelect(INPUT_TOKENS, 'inputTokens')
        .addSelect(OUTPUT_TOKENS, 'outputTokens')
        .addSelect(TOTAL_TOKENS, 'totalTokens')
        .addSelect(AVG_DURATION_MS, 'avgDurationMs')
        .addSelect('COALESCE(session.last_message_at, MAX(run.create_time))', 'lastActiveAt')
        .groupBy('session.id')
        .addGroupBy('session.title')
        .addGroupBy('session.user_id')
        .addGroupBy('session.last_message_at')
        .orderBy('COALESCE(session.last_message_at, MAX(run.create_time))', 'DESC', 'NULLS LAST')
        .addOrderBy('session.id', 'ASC')
        .limit(limit)
        .offset((page - 1) * limit)
        .getRawMany<RawSessionRow>()
    }

    const modelRows = await this.modelUsageRows(
      query,
      rows.map((row) => String(row.sessionId))
    )
    const modelsBySession = new Map<string, ChatStatisticsSessionModel[]>()
    for (const modelRow of modelRows) {
      const sessionId = String(modelRow.sessionId ?? '')
      const models = modelsBySession.get(sessionId) ?? []
      models.push({
        id: modelRow.modelId ? String(modelRow.modelId) : '',
        name: String(modelRow.modelName ?? modelRow.modelId ?? '未知模型'),
        inputTokens: toNumber(modelRow.inputTokens),
        outputTokens: toNumber(modelRow.outputTokens),
        totalTokens: toNumber(modelRow.totalTokens),
      })
      modelsBySession.set(sessionId, models)
    }
    for (const models of modelsBySession.values()) {
      models.sort((a, b) => b.totalTokens - a.totalTokens || a.id.localeCompare(b.id))
    }

    const items: ChatStatisticsSession[] = rows.map((row) => {
      const sessionId = String(row.sessionId)
      const userId = String(row.userId)
      const completedRuns = toNumber(row.completedRuns)
      const failedRuns = toNumber(row.failedRuns)
      const cancelledRuns = toNumber(row.cancelledRuns)
      return {
        sessionId,
        title: String(row.title),
        userId,
        models: modelsBySession.get(sessionId) ?? [],
        completedRuns,
        failedRuns,
        cancelledRuns,
        inputTokens: toNumber(row.inputTokens),
        outputTokens: toNumber(row.outputTokens),
        totalTokens: toNumber(row.totalTokens),
        successRate: toSuccessRate(completedRuns, failedRuns, cancelledRuns),
        avgDurationMs: row.avgDurationMs == null ? null : Math.round(toNumber(row.avgDurationMs)),
        lastActiveAt: toDateTime(row.lastActiveAt),
      }
    })

    return {
      items,
      meta: {
        itemCount: items.length,
        totalItems,
        itemsPerPage: limit,
        totalPages: Math.ceil(totalItems / limit),
        currentPage: page,
      },
    }
  }

  /**
   * 统计筛选的模型选项
   * @returns 模型选项列表
   */
  async models(): Promise<ChatStatisticsModelOption[]> {
    const models = await this.modelRepository.find({
      select: { id: true, vendor: true, modelName: true, modelCode: true },
      order: { createTime: 'DESC', id: 'ASC' },
    })
    return models.map((model) => ({
      id: model.id,
      vendor: model.vendor,
      modelName: model.modelName,
      modelCode: model.modelCode,
    }))
  }

  /**
   * 按模型汇总 Token 消耗，可按会话ID限定范围
   * @param query 筛选条件
   * @param sessionIds 会话ID列表
   */
  private async modelUsageRows(query: ChatStatisticsQueryDto, sessionIds?: string[]): Promise<RawModelUsageRow[]> {
    if (sessionIds && !sessionIds.length) return []
    const builder = (await this.runQuery(query))
      .select('run.model_id', 'modelId')
      .addSelect("COALESCE(model.model_name, run.model_id, '未知模型')", 'modelName')
      .addSelect(INPUT_TOKENS, 'inputTokens')
      .addSelect(OUTPUT_TOKENS, 'outputTokens')
      .addSelect(TOTAL_TOKENS, 'totalTokens')
    builder.groupBy('run.model_id').addGroupBy('model.model_name')
    if (sessionIds) {
      builder.addSelect('run.session_id', 'sessionId').addGroupBy('run.session_id')
      builder.andWhere('run.session_id IN (:...sessionIds)', { sessionIds })
    }
    return builder.getRawMany<RawModelUsageRow>()
  }

  /**
   * 解析并校验统计时间范围，默认最近7天
   * @param query 筛选条件
   */
  private range(query: ChatStatisticsQueryDto): { startTime: string; endTime: string } {
    const now = new Date()
    const startTime = query.startTime ?? DateUtils.formatDateTime(new Date(now.getTime() - 6 * DAY_MS))
    const endTime = query.endTime ?? DateUtils.formatDateTime(now)
    const start = parseDateTime(startTime)
    const end = parseDateTime(endTime)
    if (start.getTime() >= end.getTime()) throw new ServiceException('开始时间必须早于结束时间')
    if (end.getTime() - start.getTime() > MAX_RANGE_DAYS * DAY_MS) {
      throw new ServiceException('统计时间跨度不能超过180天')
    }
    return { startTime, endTime }
  }

  /**
   * 构建运行统计基础查询
   * @param query 筛选条件
   */
  private async runQuery(query: ChatStatisticsQueryDto) {
    const { startTime, endTime } = this.range(query)
    const builder = this.runRepository
      .createQueryBuilder('run')
      .innerJoin(AiChatSession, 'session', 'session.id = run.session_id')
      .leftJoin(AiChatModel, 'model', 'model.id = run.model_id')
      .where('session.deleted = false')
      .andWhere('run.create_time >= :startTime', { startTime })
      .andWhere('run.create_time < :endTime', { endTime })

    if (query.modelId) builder.andWhere('run.model_id = :modelId', { modelId: query.modelId })
    if (query.user) {
      builder.andWhere('session.user_id ILIKE :user', { user: `%${query.user}%` })
    }
    if (query.search) {
      builder.andWhere('(session.title ILIKE :search OR session.id ILIKE :search)', {
        search: `%${query.search}%`,
      })
    }
    return builder
  }
}
