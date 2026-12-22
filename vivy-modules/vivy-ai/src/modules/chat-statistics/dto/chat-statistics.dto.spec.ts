import type { Type } from '@nestjs/common'
import { ValidatorException } from '@vivy/core'
import { ValidationPipe } from '@vivy/core/lib/pipes/validation.pipe.js'
import { describe, expect, it } from 'vitest'
import { ChatStatisticsQueryDto } from './chat-statistics.dto.js'

function transform<T>(metatype: Type<T>, value: Record<string, unknown>, type: 'body' | 'query' = 'query'): Promise<T> {
  return ValidationPipe.transform(value, { metatype, type })
}

describe('Chat statistics request validation', () => {
  it('parses filters and pagination from query strings', async () => {
    const query = await transform(ChatStatisticsQueryDto, {
      page: '2',
      limit: '20',
      startTime: ' 2026-12-20 00:00:00 ',
      endTime: '2026-12-22 00:00:00',
      modelId: ' model-1 ',
      user: ' 张三 ',
      search: ' 项目 ',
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

    const empty = await transform(ChatStatisticsQueryDto, { startTime: '', endTime: '  ', user: '  ', search: '' })
    expect(empty).toMatchObject({ page: 1, limit: 10 })
    expect(empty.startTime).toBeUndefined()
    expect(empty.endTime).toBeUndefined()
    expect(empty.user).toBeUndefined()
    expect(empty.search).toBeUndefined()
  })

  it('rejects invalid time and search values', async () => {
    for (const invalid of [
      { startTime: '2026-12-20' },
      { startTime: '2026/12/20 00:00:00' },
      { endTime: '2026-12-22T00:00:00' },
      { user: 'x'.repeat(51) },
      { search: 'x'.repeat(101) },
    ]) {
      await expect(transform(ChatStatisticsQueryDto, invalid)).rejects.toBeInstanceOf(ValidatorException)
    }
  })
})
