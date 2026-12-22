import { createServer } from 'node:http'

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
  stream_options?: { include_usage?: boolean }
}

interface ToolCall {
  name: string
  args: Record<string, unknown>
}

const SLOW_DELAY_MS = 5_000

function getToolCalls(prompt: string, tools: string[]): ToolCall[] {
  if (prompt === 'Test an MCP tool' && tools.includes('system_system_hello')) {
    return [{ name: 'system_system_hello', args: { name: 'Test User' } }]
  }
  if (prompt === 'Test MCP resources and prompts' && tools.includes('mcp_list_resources')) {
    return [
      { name: 'mcp_list_resources', args: { server: 'system' } },
      { name: 'mcp_list_resources', args: { server: 'system', templates: true } },
      { name: 'mcp_read_resource', args: { server: 'system', uri: 'vivy://demo/reports/2026-11' } },
      { name: 'mcp_list_prompts', args: { server: 'system' } },
      {
        name: 'mcp_get_prompt',
        args: { server: 'system', name: 'system_report_summary', arguments: { subject: 'work orders' } },
      },
    ]
  }
  if (prompt === 'Create a test file' && tools.includes('write_file')) {
    return [
      { name: 'write_todos', args: { todos: [{ content: 'Save the working file', status: 'completed' }] } },
      { name: 'write_file', args: { file_path: '/report.md', content: 'Test report contents' } },
    ]
  }
  if (prompt === 'Read the test file' && tools.includes('read_file')) {
    return [{ name: 'read_file', args: { file_path: '/report.md' } }]
  }
  if (prompt === 'Create multiple test files' && tools.includes('write_file')) {
    return [
      { name: 'write_file', args: { file_path: '/report.md', content: 'Test report contents' } },
      { name: 'write_file', args: { file_path: '/keep.md', content: 'Retained test file contents' } },
    ]
  }
  if (prompt === 'Read the retained file' && tools.includes('read_file')) {
    return [{ name: 'read_file', args: { file_path: '/keep.md' } }]
  }
  if (prompt === 'Delete the test file' && tools.includes('delete')) {
    return [{ name: 'delete', args: { file_path: '/report.md' } }]
  }
  if (prompt === 'Delete multiple files' && tools.includes('delete')) {
    return [
      { name: 'delete', args: { file_path: '/report.md' } },
      { name: 'delete', args: { file_path: '/keep.md' } },
    ]
  }
  if (prompt === 'Delete files in parallel' && tools.includes('delete')) {
    return [
      { name: 'delete', args: { file_path: '/report.md' } },
      { name: 'delete', args: { file_path: '/keep.md' } },
    ]
  }
  if (prompt === 'Delete and write files in parallel' && tools.includes('delete') && tools.includes('write_file')) {
    return [
      { name: 'delete', args: { file_path: '/report.md' } },
      { name: 'write_file', args: { file_path: '/keep.md', content: 'Retained test file contents' } },
    ]
  }
  if (['Ask the user', 'Ask before deleting'].includes(prompt) && tools.includes('ask_user')) {
    const question = {
      name: 'ask_user',
      args: {
        questions: [
          { content: 'Choose the report format', options: ['Markdown', 'Plain text'] },
          { content: 'Choose the report tone', options: ['Formal', 'Concise'] },
        ],
      },
    }
    return prompt === 'Ask the user' ? [question] : [question, { name: 'delete', args: { file_path: '/report.md' } }]
  }
  return []
}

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
    const usage = () => {
      if (!body.stream_options?.include_usage) return
      response.write(
        `data: ${JSON.stringify({
          id: `fixture-${calls.length}`,
          object: 'chat.completion.chunk',
          created: 1,
          model: body.model,
          choices: [],
          usage: { prompt_tokens: 12, completion_tokens: 6, total_tokens: 18 },
        })}\n\n`
      )
    }
    const done = () => response.end('data: [DONE]\n\n')
    delta({ role: 'assistant', content: '' })

    if (body.model === 'slow') {
      delta({ content: 'Partial reply' })
      setTimeout(() => {
        if (response.destroyed) return
        delta({ content: 'Done' }, 'stop')
        usage()
        done()
      }, SLOW_DELAY_MS).unref()
      return
    }

    const last = body.messages.at(-1)
    const userIndex = body.messages.findLastIndex((item) => item.role === 'user')
    const prompt = body.messages[userIndex]?.content ?? ''
    const step = body.messages.slice(userIndex + 1).filter((item) => item.role === 'tool').length
    const plan = getToolCalls(prompt, tools)
    const parallel = ['Delete files in parallel', 'Delete and write files in parallel'].includes(prompt)
    const toolCalls = parallel ? (step === 0 ? plan : []) : plan.slice(step, step + 1)

    if (toolCalls.length) {
      if (toolCalls[0].name === 'delete') delta({ content: 'Preparing to delete the working file.' })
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
      const text = last?.role === 'tool' ? `Tool completed: ${last.content}` : `Turn ${turns} reply: ${prompt}`
      delta({ content: text.slice(0, 5) })
      delta({ content: text.slice(5) }, 'stop')
    }

    usage()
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
