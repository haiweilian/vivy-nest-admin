import { AIMessage, HumanMessage, ToolMessage } from '@langchain/core/messages'
import { describe, expect, it, vi } from 'vitest'

import { adaptAgentModelHistory } from './model.js'

vi.mock('server-only', () => ({}))

describe('model history when switching providers', () => {
  it('preserves signed thinking and reasoning fields when continuing with the same provider', () => {
    const anthropic = new AIMessage({
      content: [{ type: 'thinking', thinking: '公开思考', signature: 'fixture-signature' }],
      response_metadata: { model_provider: 'anthropic' },
    })
    const deepseek = new AIMessage({
      content: '回复正文',
      additional_kwargs: { reasoning_content: '本轮工具调用前的思考' },
      response_metadata: { model_provider: 'deepseek' },
      tool_calls: [{ id: 'call-file', name: 'read_file', args: { file_path: '/notes.md' } }],
    })

    expect(adaptAgentModelHistory([anthropic], 'anthropic')[0]).toBe(anthropic)
    expect(adaptAgentModelHistory([deepseek], 'deepseek')[0]).toBe(deepseek)
  })

  it('only adapts foreign assistant inputs while retaining message IDs, text and tool links', () => {
    const user = new HumanMessage({ id: 'user-1', content: '继续整理方案' })
    const assistant = new AIMessage({
      id: 'assistant-1',
      content: [
        { type: 'thinking', thinking: '公开思考', signature: 'fixture-signature' },
        { type: 'redacted_thinking', data: 'opaque-fixture' },
        { type: 'text', text: '先读取工作备忘。' },
        { type: 'tool_use', id: 'call-file', name: 'read_file', input: {} },
      ],
      response_metadata: { model_provider: 'anthropic' },
      additional_kwargs: { provider_specific: 'foreign-field' },
      tool_calls: [{ id: 'call-file', name: 'read_file', args: { file_path: '/notes.md' } }],
    })
    const tool = new ToolMessage({
      id: 'tool-1',
      content: '原会话中的工作备忘',
      tool_call_id: 'call-file',
    })
    const messages = [user, assistant, tool]
    const original = JSON.stringify(messages)
    const adapted = adaptAgentModelHistory(messages, 'openai')

    expect(adapted[0]).toBe(user)
    expect(adapted[2]).toBe(tool)
    expect(adapted[1]).toMatchObject({
      id: 'assistant-1',
      content: [{ type: 'text', text: '先读取工作备忘。' }],
      tool_calls: assistant.tool_calls,
      additional_kwargs: {},
    })
    expect(JSON.stringify(adapted[1])).not.toContain('fixture-signature')
    expect(JSON.stringify(messages)).toBe(original)
  })

  it('does not guess the provider of messages without provider metadata', () => {
    const message = new AIMessage({ content: '普通历史回复' })

    expect(adaptAgentModelHistory([message], 'anthropic')[0]).toBe(message)
  })
})
