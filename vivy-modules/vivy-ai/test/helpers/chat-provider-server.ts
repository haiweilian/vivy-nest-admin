import { createServer } from 'node:http'

/** 供应商收到的请求，用例据此断言轮次、工具清单与调用次数 */
export interface ProviderCall {
  model: string
  messages: { role: string; content: string }[]
  tools: string[]
}

export interface ChatProviderServer {
  url: string
  calls: ProviderCall[]
  close: () => Promise<void>
}

interface ProviderBody {
  model: string
  messages: { role: string; content: string }[]
  tools?: { function: { name: string } }[]
}

interface ToolCall {
  name: string
  args: Record<string, unknown>
}

/** 慢响应先输出正文再停住，覆盖取消和断连时保留部分回复 */
const SLOW_DELAY_MS = 5_000

/** 按用户输入决定这一轮是否发起工具调用，工具结果返回后改为输出正文 */
function planToolCalls(prompt: string, tools: string[]): ToolCall[] {
  if (prompt === '测试文件' && tools.includes('write_file')) {
    return [
      { name: 'write_todos', args: { todos: [{ content: '保存工作文件', status: 'completed' }] } },
      { name: 'write_file', args: { file_path: '/report.md', content: '测试报告内容' } },
    ]
  }
  if (prompt === '读取文件' && tools.includes('read_file')) {
    return [{ name: 'read_file', args: { file_path: '/report.md' } }]
  }
  return []
}

/**
 * 用真实模型SDK的协议模拟供应商：正文分片、工具调用、失败与慢响应都在本地回环完成，
 * 用例因此可以验证规划、工作文件、重试和取消，而不调用付费模型。
 */
export async function chatProviderServer(): Promise<ChatProviderServer> {
  const calls: ProviderCall[] = []
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = []
    for await (const chunk of request) {
      chunks.push(Buffer.from(chunk))
    }

    const body = JSON.parse(Buffer.concat(chunks).toString()) as ProviderBody
    const tools = body.tools?.map((tool) => tool.function.name) ?? []
    calls.push({ model: body.model, messages: body.messages, tools })

    if (body.model === 'fail') {
      response.writeHead(500, { 'Content-Type': 'application/json' })
      response.end('{"error":{"message":"fixture"}}')
      return
    }

    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const delta = (content: unknown, reason: string | null = null) =>
      response.write(
        `data: ${JSON.stringify({
          id: `fixture-${calls.length}`,
          object: 'chat.completion.chunk',
          created: 1,
          model: body.model,
          choices: [{ index: 0, delta: content, finish_reason: reason }],
        })}\n\n`
      )
    const done = () => response.end('data: [DONE]\n\n')
    delta({ role: 'assistant', content: '' })

    if (body.model === 'slow') {
      delta({ content: '部分回复' })
      setTimeout(() => {
        if (response.destroyed) return
        delta({ content: '已完成' }, 'stop')
        done()
      }, SLOW_DELAY_MS).unref()
      return
    }

    const last = body.messages.at(-1)
    const prompt = [...body.messages].reverse().find((item) => item.role === 'user')?.content ?? ''
    const toolCalls = last?.role === 'user' ? planToolCalls(prompt, tools) : []

    if (toolCalls.length) {
      delta(
        {
          tool_calls: toolCalls.map((tool, index) => ({
            index,
            id: `call-${calls.length}-${index}`,
            type: 'function',
            function: { name: tool.name, arguments: JSON.stringify(tool.args) },
          })),
        },
        'tool_calls'
      )
    } else {
      const turns = body.messages.filter((item) => item.role === 'user').length
      const text = last?.role === 'tool' ? `工具执行完成：${last.content}` : `第${turns}轮回复：${prompt}`
      // 正文分两片下发，让用例覆盖增量合并而不是只看最终快照。
      delta({ content: text.slice(0, 5) })
      delta({ content: text.slice(5) }, 'stop')
    }

    done()
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('fixture bind failed')

  return {
    url: `http://127.0.0.1:${address.port}`,
    calls,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      }),
  }
}
