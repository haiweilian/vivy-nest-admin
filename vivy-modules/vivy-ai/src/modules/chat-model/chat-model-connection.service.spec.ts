import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { chatModelProviderServer } from '../../../test/helpers/chat-model-provider-server.js'
import { ChatModelConnectionService } from './chat-model-connection.service.js'
import { ChatModelProvider, ChatModelTestMode } from './chat-model.types.js'
import { AiChatModel } from './entities/ai-chat-model.entity.js'

describe('AI model provider connections', () => {
  let server: Awaited<ReturnType<typeof chatModelProviderServer>>
  let connection: ChatModelConnectionService

  beforeAll(async () => {
    server = await chatModelProviderServer()
    const module = await Test.createTestingModule({ providers: [ChatModelConnectionService] }).compile()
    connection = module.get(ChatModelConnectionService)
    await module.close()
  })

  afterAll(async () => server?.close())

  function config(provider: ChatModelProvider, modelCode = 'fixture'): AiChatModel {
    return Object.assign(new AiChatModel(), {
      id: 'fixture-id',
      provider,
      vendor: 'fixture',
      modelName: 'fixture',
      modelCode,
      baseUrl: server.url + (provider === ChatModelProvider.ANTHROPIC ? '' : '/v1'),
      secretKey: 'sk-fixture-secret',
    })
  }

  it.each(Object.values(ChatModelProvider))('collects streamed text using the real %s SDK', async (provider) => {
    const result = await connection.test(config(provider), ChatModelTestMode.CHAT)
    expect(result).toMatchObject({ success: true, response: '连接成功', streaming: true, toolCalls: [] })
    const request = server.requests.at(-1)
    expect(request.body).toMatchObject({ model: 'fixture', stream: true, max_tokens: 256, temperature: 0 })
    expect(request.path).toBe(provider === ChatModelProvider.ANTHROPIC ? '/v1/messages' : '/v1/chat/completions')
    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 4, totalTokens: 14 })
    if (provider !== ChatModelProvider.ANTHROPIC) {
      expect(request.body).toMatchObject({ stream_options: { include_usage: true } })
    }
  })

  it.each(Object.values(ChatModelProvider))(
    'reassembles streamed tool arguments using the real %s SDK',
    async (provider) => {
      const result = await connection.test(config(provider), ChatModelTestMode.TOOL)
      expect(result).toMatchObject({
        success: true,
        streaming: true,
        toolCalls: [{ name: 'ai_connection_check', args: { message: '连接成功' } }],
      })
      expect(server.requests.at(-1).body.tools).toHaveLength(1)
    }
  )

  it('does not expose a provider error that contains the credential', async () => {
    const result = await connection.test(
      config(ChatModelProvider.OPENAI, 'fixture-auth-failure'),
      ChatModelTestMode.CHAT
    )
    expect(result).toMatchObject({ success: false, errorCode: 'AUTHENTICATION_FAILED' })
    expect(JSON.stringify(result)).not.toContain('sk-fixture-secret')
    expect(JSON.stringify(result)).not.toContain('Rejected')
  })

  it('aborts an unresponsive connection using the test caller deadline', async () => {
    const originalTimeout = AbortSignal.timeout.bind(AbortSignal)
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => originalTimeout(50))
    const result = await connection.test(config(ChatModelProvider.OPENAI, 'fixture-timeout'), ChatModelTestMode.CHAT)
    expect(result).toMatchObject({ success: false, errorCode: 'TIMEOUT' })
    expect(timeout).toHaveBeenCalledWith(30_000)
    expect(result.latencyMs).toBeLessThan(5000)
  })
})
