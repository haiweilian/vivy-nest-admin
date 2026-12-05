import { AIMessage, HumanMessage, ToolMessage } from '@langchain/core/messages'
import { FakeListChatModel } from '@langchain/core/utils/testing'
import { MemorySaver } from '@langchain/langgraph'
import { describe, expect, it, vi } from 'vitest'
import { createChatAgent } from './agent.js'
import { createAgentModel } from './model.js'

vi.mock('server-only', () => ({}))
vi.mock('./model.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./model.js')>()),
  createAgentModel: vi.fn(),
}))

describe('Agent 内置技能', () => {
  it('在提示词中发布图表技能，并通过文件工具只读访问', async () => {
    const path = '/skills/chart-rendering/SKILL.md'
    const reply = [
      '图表如下。\n',
      '```chart',
      '{"type":"column","title":"登录次数","data":[{"状态":"成功","次数":12}],"encoding":{"x":"状态","y":"次数"}}',
      '```',
    ].join('\n')
    const model = new FakeListChatModel({ responses: [] })
    vi.spyOn(model, 'bindTools').mockReturnValue(model)
    const generate = vi
      .spyOn(model, '_generate')
      .mockResolvedValueOnce({
        generations: [
          {
            text: '',
            message: new AIMessage({
              content: '',
              tool_calls: [
                { id: 'read-skill', name: 'read_file', args: { file_path: path } },
                {
                  id: 'write-skill',
                  name: 'write_file',
                  args: { file_path: '/skills/chart-rendering/notes.md', content: '测试写入' },
                },
              ],
            }),
          },
        ],
      })
      .mockResolvedValueOnce({ generations: [{ text: reply, message: new AIMessage(reply) }] })
    vi.mocked(createAgentModel).mockReturnValue(model as unknown as ReturnType<typeof createAgentModel>)

    const agent = createChatAgent(
      { provider: 'openai', modelCode: 'fixture', baseUrl: '', secretKey: '' },
      new MemorySaver(),
      []
    )
    const input = { messages: [new HumanMessage('用柱状图展示登录次数')] }
    const result = await agent.invoke(input as unknown as Parameters<typeof agent.invoke>[0], {
      configurable: { thread_id: 'chart-skill' },
      context: { userId: 'user', sessionId: 'chart-skill', runId: 'run' },
    })

    const prompt = JSON.stringify(generate.mock.calls[0][0][0].content)
    expect(prompt).toContain(path)
    expect(prompt).not.toContain('meta.totalItems')
    const tools = result.messages.filter((message): message is ToolMessage => ToolMessage.isInstance(message))
    const skill = tools.find((message) => message.tool_call_id === 'read-skill')
    expect(JSON.stringify(skill?.content)).toContain('meta.totalItems')
    expect(JSON.stringify(skill?.content)).toContain('```chart')
    const write = tools.find((message) => message.tool_call_id === 'write-skill')
    expect(JSON.stringify(write?.content)).toContain('permission denied')
    expect(result.messages.at(-1)?.content).toBe(reply)
  })
})
