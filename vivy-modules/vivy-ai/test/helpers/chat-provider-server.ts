import { createServer } from 'node:http'

/** 供应商收到的请求，用例据此断言轮次、工具清单与调用次数 */
export interface ProviderCall {
  model: string
  messages: { role: string; content: string }[]
  tools: string[]
  parallelToolCalls?: boolean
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
  parallel_tool_calls?: boolean
}

interface ToolCall {
  name: string
  args: Record<string, unknown>
}

/** 慢响应先输出正文再停住，覆盖取消和断连时保留部分回复 */
const SLOW_DELAY_MS = 5_000

/** 按用户输入决定这一轮是否发起工具调用，工具结果返回后改为输出正文 */
function getToolCalls(prompt: string, tools: string[]): ToolCall[] {
  if (prompt === '测试 MCP 工具' && tools.includes('system_system_hello')) {
    return [{ name: 'system_system_hello', args: { name: '测试用户' } }]
  }
  if (prompt === '测试 MCP 资源和提示词' && tools.includes('mcp_list_resources')) {
    return [
      { name: 'mcp_list_resources', args: { server: 'system' } },
      { name: 'mcp_list_resources', args: { server: 'system', templates: true } },
      { name: 'mcp_read_resource', args: { server: 'system', uri: 'vivy://demo/reports/2026-11' } },
      { name: 'mcp_list_prompts', args: { server: 'system' } },
      {
        name: 'mcp_get_prompt',
        args: { server: 'system', name: 'system_report_summary', arguments: { subject: '工单' } },
      },
    ]
  }
  if (prompt === '测试文件' && tools.includes('write_file')) {
    return [
      { name: 'write_todos', args: { todos: [{ content: '保存工作文件', status: 'completed' }] } },
      { name: 'write_file', args: { file_path: '/report.md', content: '测试报告内容' } },
    ]
  }
  if (prompt === '读取文件' && tools.includes('read_file')) {
    return [{ name: 'read_file', args: { file_path: '/report.md' } }]
  }
  if (prompt === '测试批量文件' && tools.includes('write_file')) {
    return [
      { name: 'write_file', args: { file_path: '/report.md', content: '测试报告内容' } },
      { name: 'write_file', args: { file_path: '/keep.md', content: '测试保留内容' } },
    ]
  }
  if (prompt === '读取保留文件' && tools.includes('read_file')) {
    return [{ name: 'read_file', args: { file_path: '/keep.md' } }]
  }
  if (prompt === '删除文件' && tools.includes('delete')) {
    return [{ name: 'delete', args: { file_path: '/report.md' } }]
  }
  if (prompt === '批量删除文件' && tools.includes('delete')) {
    return [
      { name: 'delete', args: { file_path: '/report.md' } },
      { name: 'delete', args: { file_path: '/keep.md' } },
    ]
  }
  if (prompt === '并行删除' && tools.includes('delete')) {
    return [
      { name: 'delete', args: { file_path: '/report.md' } },
      { name: 'delete', args: { file_path: '/keep.md' } },
    ]
  }
  if (prompt === '并行删除和写入' && tools.includes('delete') && tools.includes('write_file')) {
    return [
      { name: 'delete', args: { file_path: '/report.md' } },
      { name: 'write_file', args: { file_path: '/keep.md', content: '测试保留内容' } },
    ]
  }
  if (['询问用户', '先询问再删除'].includes(prompt) && tools.includes('ask_user')) {
    const question = {
      name: 'ask_user',
      args: {
        questions: [
          { content: '选择报告格式', options: ['Markdown', '纯文本'] },
          { content: '选择报告语气', options: ['正式', '简明'] },
        ],
      },
    }
    return prompt === '询问用户' ? [question] : [question, { name: 'delete', args: { file_path: '/report.md' } }]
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
    calls.push({ model: body.model, messages: body.messages, tools, parallelToolCalls: body.parallel_tool_calls })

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
    const userIndex = body.messages.findLastIndex((item) => item.role === 'user')
    const prompt = body.messages[userIndex]?.content ?? ''
    const step = body.messages.slice(userIndex + 1).filter((item) => item.role === 'tool').length
    const plan = getToolCalls(prompt, tools)
    const parallel = ['并行删除', '并行删除和写入'].includes(prompt)
    const toolCalls = parallel ? (step === 0 ? plan : []) : plan.slice(step, step + 1)

    if (toolCalls.length) {
      if (toolCalls[0].name === 'delete') delta({ content: '准备删除工作文件。' })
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
