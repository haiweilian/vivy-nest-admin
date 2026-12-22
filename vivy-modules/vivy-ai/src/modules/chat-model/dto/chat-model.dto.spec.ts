import type { Type } from '@nestjs/common'
import { ValidatorException } from '@vivy/core'
import { ValidationPipe } from '@vivy/core/lib/pipes/validation.pipe.js'
import { describe, expect, it } from 'vitest'
import { CreateChatModelDto, ListChatModelDto, UpdateChatModelDto } from './chat-model.dto.js'

function transform<T>(metatype: Type<T>, value: Record<string, unknown>, type: 'body' | 'query' = 'body'): Promise<T> {
  return ValidationPipe.transform(value, { metatype, type })
}

const payload = {
  provider: 'openai',
  vendor: 'fixture',
  modelName: '测试模型',
  modelCode: 'fixture-model',
  baseUrl: 'https://fixture.example/v1',
  secretKey: 'sk-fixture-secret',
}

describe('AI model request validation', () => {
  it('excludes client-supplied identity and audit fields', async () => {
    const model = await transform(CreateChatModelDto, {
      ...payload,
      id: 'client-id',
      createBy: 'client-user',
      updateBy: 'client-user',
    })
    expect(model).toMatchObject({
      provider: 'openai',
      vendor: 'fixture',
      modelName: '测试模型',
      modelCode: 'fixture-model',
      baseUrl: 'https://fixture.example/v1',
      secretKey: 'sk-fixture-secret',
    })
    for (const field of ['id', 'createBy', 'updateBy']) {
      expect(model).not.toHaveProperty(field)
    }
    expect(model.status).toBeUndefined()
  })

  it('uses default optional-field semantics and validates supplied values', async () => {
    const model = await transform(UpdateChatModelDto, { modelName: '新名称', status: null })
    expect(model.modelName).toBe('新名称')
    expect(model.secretKey).toBeUndefined()
    expect(model.status).toBeNull()
    expect((await transform(UpdateChatModelDto, { secretKey: null })).secretKey).toBeNull()
    await expect(transform(CreateChatModelDto, { ...payload, secretKey: null })).rejects.toBeInstanceOf(
      ValidatorException
    )
    for (const invalid of [
      { secretKey: '' },
      { secretKey: '   ' },
      { secretKey: 'sk fixture' },
      { status: '2' },
      { provider: 'unknown' },
      { baseUrl: 'file:///tmp/example' },
    ]) {
      await expect(transform(UpdateChatModelDto, invalid)).rejects.toBeInstanceOf(ValidatorException)
    }
  })

  it('reuses project pagination and allows declared search filters', async () => {
    const query = await transform(
      ListChatModelDto,
      { page: '2', limit: '20', provider: 'deepseek', status: '0' },
      'query'
    )
    expect(query).toMatchObject({ page: 2, limit: 20, provider: 'deepseek', status: '0' })
    const filters = await transform(ListChatModelDto, { search: '测试', extra: 'ignored' }, 'query')
    expect(filters).toMatchObject({
      page: 1,
      limit: 10,
      search: '测试',
    })
    expect(filters).not.toHaveProperty('extra')
    for (const invalid of [{ limit: '0' }, { page: '0' }, { limit: 'not-a-number' }]) {
      await expect(transform(ListChatModelDto, invalid, 'query')).rejects.toBeInstanceOf(ValidatorException)
    }
  })
})
