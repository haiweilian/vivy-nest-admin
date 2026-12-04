import type { ProtocolEvent } from '@langchain/langgraph/stream'
import { describe, expect, it } from 'vitest'
import type { AgentStreamEvent } from '../schemas.js'
import { askUserTool } from '../tools/ask-user.js'

import { collectToolLabels } from './helpers.js'
import { AgentProtocol } from './protocol.js'

const messageId = '10000000-0000-4000-8000-000000000001'

function event(method: string, data: unknown, namespace: string[] = [], node?: string): ProtocolEvent {
  return {
    type: 'event',
    seq: 0,
    method,
    params: { data, namespace, node, timestamp: Date.now() },
  }
}

function modelEvent(
  protocol: AgentProtocol,
  data: Record<string, unknown>,
  runId = 'model-run',
  namespace: string[] = []
) {
  protocol.accept(event('messages', { run_id: runId, ...data }, namespace, 'model_request'))
}

function reasoning(protocol: AgentProtocol, text: string, runId = 'model-run') {
  modelEvent(protocol, { event: 'message-start', id: runId }, runId)
  modelEvent(
    protocol,
    {
      event: 'content-block-delta',
      index: 0,
      delta: { type: 'reasoning-delta', reasoning: text },
    },
    runId
  )
}

describe('agent protocol adaptation', () => {
  it('uses the display labels of built-in, local and MCP tools in tool events', () => {
    const protocol = new AgentProtocol(messageId, () => {})
    protocol.setToolLabels(
      collectToolLabels([
        askUserTool,
        { name: 'system_reports', metadata: { title: ' 查询报表 ', annotations: { title: '报表' } } },
        { name: 'system_hello', metadata: { annotations: { title: '获取系统问候' } } },
        { name: 'external_search', metadata: { title: 'Search' } },
      ])
    )

    const labels = [
      ['read_file', '读取工作文件'],
      ['ask_user', '询问用户信息'],
      ['system_reports', '查询报表'],
      ['system_hello', '获取系统问候'],
      ['external_search', 'external_search'],
      ['custom', 'custom'],
    ]
    for (const [name] of labels) {
      protocol.accept(event('tools', { event: 'tool-started', tool_call_id: name, tool_name: name, input: {} }))
    }

    expect(protocol.parts).toMatchObject(labels.map(([name, label]) => ({ type: 'tool', name, label })))
  })

  it('continues the running status for later reasoning blocks without restarting after answer text', () => {
    const protocol = new AgentProtocol(messageId, () => {})
    reasoning(protocol, '第一块思考')
    modelEvent(protocol, {
      event: 'content-block-finish',
      index: 0,
      content: { type: 'reasoning', reasoning: '第一块思考' },
    })
    modelEvent(protocol, {
      event: 'content-block-start',
      index: 1,
      content: { type: 'reasoning', reasoning: '' },
    })

    expect(protocol.parts[0]).toMatchObject({ status: 'running' })
    expect(protocol.parts[0]).not.toHaveProperty('finishedAt', expect.any(String))

    modelEvent(protocol, {
      event: 'content-block-delta',
      index: 1,
      delta: { type: 'reasoning-delta', reasoning: '第二块思考' },
    })
    modelEvent(protocol, {
      event: 'content-block-start',
      index: 2,
      content: { type: 'text', text: '正文' },
    })
    modelEvent(protocol, {
      event: 'content-block-finish',
      index: 1,
      content: { type: 'reasoning', reasoning: '第二块思考' },
    })

    expect(protocol.parts[0]).toMatchObject({
      status: 'completed',
      text: '第一块思考\n\n第二块思考',
      finishedAt: expect.any(String),
    })
  })

  it('shows model waiting immediately and keeps reasoning deltas separate from answer text', () => {
    const events: AgentStreamEvent[] = []
    const protocol = new AgentProtocol(messageId, (event) => events.push(event))
    modelEvent(protocol, { event: 'message-start', id: 'model-message' })

    expect(protocol.parts).toMatchObject([{ type: 'reasoning', text: '', status: 'running' }])

    for (const text of ['先分析目标。', '再组织答案。']) {
      modelEvent(protocol, {
        event: 'content-block-delta',
        index: 0,
        delta: { type: 'reasoning-delta', reasoning: text },
      })
    }
    modelEvent(protocol, {
      event: 'content-block-finish',
      index: 0,
      content: { type: 'reasoning', reasoning: '先分析目标。再组织答案。' },
    })
    modelEvent(protocol, {
      event: 'content-block-start',
      index: 1,
      content: { type: 'text', text: '' },
    })
    modelEvent(protocol, {
      event: 'content-block-delta',
      index: 1,
      delta: { type: 'text-delta', text: '这是答' },
    })
    modelEvent(protocol, {
      event: 'content-block-finish',
      index: 1,
      content: { type: 'text', text: '这是答案。' },
    })
    modelEvent(protocol, {
      event: 'message-finish',
      usage: { input_tokens: 10, output_tokens: 20 },
    })

    expect(protocol.parts).toMatchObject([
      {
        type: 'reasoning',
        text: '先分析目标。再组织答案。',
        status: 'completed',
        finishedAt: expect.any(String),
      },
      { type: 'text', text: '这是答案。' },
    ])
    expect(
      events
        .filter((event) => event.type === 'reasoning.delta')
        .map((event) => event.delta)
        .join('')
    ).toBe('先分析目标。再组织答案。')
    expect(
      events
        .filter((event) => event.type === 'message.delta')
        .map((event) => event.delta)
        .join('')
    ).toBe('这是答')
    expect(protocol.usage).toEqual({
      inputTokens: 10,
      outputTokens: 20,
      totalTokens: 30,
    })
  })

  it('replaces complete reasoning blocks without duplicating text and preserves interleaved calls', () => {
    const protocol = new AgentProtocol(messageId, () => {})
    reasoning(protocol, '第一段思考', 'first')
    modelEvent(
      protocol,
      {
        event: 'content-block-start',
        index: 1,
        content: { type: 'reasoning', reasoning: '第二段' },
      },
      'first'
    )
    modelEvent(
      protocol,
      {
        event: 'content-block-finish',
        index: 1,
        content: { type: 'reasoning', reasoning: '第二段思考' },
      },
      'first'
    )
    modelEvent(
      protocol,
      {
        event: 'content-block-finish',
        index: 2,
        content: { type: 'text', text: '先整理文件。' },
      },
      'first'
    )
    modelEvent(protocol, { event: 'message-finish' }, 'first')
    protocol.accept(
      event(
        'tools',
        {
          event: 'tool-started',
          tool_call_id: 'file',
          tool_name: 'write_file',
          input: JSON.stringify({ file_path: '/notes.md', content: '备忘' }),
        },
        ['tools:file']
      )
    )
    protocol.accept(
      event(
        'tools',
        {
          event: 'tool-finished',
          tool_call_id: 'file',
          output: {
            lg_name: 'Command',
            update: {
              messages: [
                {
                  kwargs: {
                    content: '已写入',
                    artifact: { fileId: 'notes', path: '/notes.md' },
                  },
                },
              ],
              files: { privateSnapshot: '不可用作页面结果' },
            },
          },
        },
        ['tools:file']
      )
    )
    reasoning(protocol, '依据文件继续分析', 'second')
    modelEvent(
      protocol,
      {
        event: 'content-block-finish',
        index: 1,
        content: { type: 'text', text: '最终方案。' },
      },
      'second'
    )
    protocol.finish('completed')

    expect(protocol.parts.map((part) => part.type)).toEqual(['reasoning', 'text', 'tool', 'reasoning', 'text'])
    expect(protocol.parts[0]).toMatchObject({ text: '第一段思考\n\n第二段思考' })
    expect(protocol.parts[2]).toMatchObject({
      status: 'completed',
      input: { file_path: '/notes.md', content: '备忘' },
      output: '已写入',
      artifact: { fileId: 'notes', path: '/notes.md' },
    })
    expect(JSON.stringify(protocol.parts)).not.toContain('privateSnapshot')
  })

  it.each(['failed', 'cancelled'] as const)('settles unfinished reasoning and tools when a run is %s', (status) => {
    const protocol = new AgentProtocol(messageId, () => {})
    reasoning(protocol, '已收到的部分思考')
    protocol.accept(
      event('tools', {
        event: 'tool-started',
        tool_call_id: 'file',
        tool_name: 'read_file',
        input: {},
      })
    )
    protocol.finish(status)

    expect(protocol.parts).toMatchObject([
      {
        type: 'reasoning',
        text: '已收到的部分思考',
        status,
        finishedAt: expect.any(String),
      },
      { type: 'tool', status },
    ])
  })

  it('uses tool message error status without exposing a raw tool exception', () => {
    const protocol = new AgentProtocol(messageId, () => {})
    protocol.accept(
      event('tools', {
        event: 'tool-started',
        tool_call_id: 'read',
        tool_name: 'read_file',
        input: {},
      })
    )
    protocol.accept(
      event('tools', {
        event: 'tool-finished',
        tool_call_id: 'read',
        output: JSON.stringify({ kwargs: { status: 'error', content: '文件不存在。' } }),
      })
    )

    expect(protocol.parts[0]).toMatchObject({ status: 'failed', output: '文件不存在。' })

    protocol.accept(
      event('tools', {
        event: 'tool-started',
        tool_call_id: 'error',
        tool_name: 'custom',
        input: {},
      })
    )
    protocol.accept(
      event('tools', {
        event: 'tool-error',
        tool_call_id: 'error',
        message: 'private exception',
      })
    )

    expect(protocol.parts[1]).toMatchObject({ status: 'failed', output: '执行失败。' })
    expect(JSON.stringify(protocol.parts)).not.toContain('private exception')
  })
})
