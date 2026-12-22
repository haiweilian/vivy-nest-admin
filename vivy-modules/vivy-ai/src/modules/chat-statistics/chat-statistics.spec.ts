import { ValidatorException } from '@vivy/core'
import { ValidationPipe } from '@vivy/core/lib/pipes/validation.pipe.js'
import { DataSource } from 'typeorm'
import { describe, expect, it } from 'vitest'
import { AiChatRun } from '../chat/entities/ai-chat-run.entity.js'
import { AiChatModel } from '../chat-model/entities/ai-chat-model.entity.js'
import { ChatStatisticsService } from './chat-statistics.service.js'
import { ChatStatisticsQueryDto } from './dto/chat-statistics.dto.js'

function transform(value: Record<string, unknown>): Promise<ChatStatisticsQueryDto> {
  return ValidationPipe.transform(value, { metatype: ChatStatisticsQueryDto, type: 'query' })
}

describe('Chat statistics request validation', () => {
  it('parses filters and pagination from query strings', async () => {
    const query = await transform({
      page: '2',
      limit: '20',
      startTime: '2026-12-20 00:00:00',
      endTime: '2026-12-22 00:00:00',
      modelId: 'model-1',
      user: '张三',
      search: '项目',
    })
    expect(query).toMatchObject({
      page: 2,
      limit: 20,
      startTime: '2026-12-20 00:00:00',
      endTime: '2026-12-22 00:00:00',
      modelId: 'model-1',
      user: '张三',
      search: '项目',
    })

    expect(await transform({})).toMatchObject({ page: 1, limit: 10 })
  })

  it('rejects invalid query parameter types and lengths', async () => {
    for (const invalid of [{ startTime: ['2026-12-20'] }, { user: 'x'.repeat(51) }, { search: 'x'.repeat(101) }]) {
      await expect(transform(invalid)).rejects.toBeInstanceOf(ValidatorException)
    }
  })

  it('validates the date and range before querying statistics', async () => {
    const dataSource = new DataSource({ type: 'postgres' })
    const service = new ChatStatisticsService(
      dataSource.getRepository(AiChatRun),
      dataSource.getRepository(AiChatModel)
    )
    const endTime = '2026-12-22 00:00:00'

    for (const startTime of ['2026-12-20', '2026/12/20 00:00:00', '2026-12-20T00:00:00', '2026-02-29 00:00:00']) {
      await expect(service.overview(await transform({ startTime, endTime }))).rejects.toThrow('统计时间无效')
    }

    await expect(service.overview(await transform({ startTime: endTime, endTime }))).rejects.toThrow(
      '开始时间必须早于结束时间'
    )
    await expect(service.overview(await transform({ startTime: '2026-05-01 00:00:00', endTime }))).rejects.toThrow(
      '统计时间跨度不能超过180天'
    )
  })
})
