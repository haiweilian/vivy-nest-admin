import { fileURLToPath } from 'node:url'
import { AIMessage, ToolMessage } from '@langchain/core/messages'
import type { StructuredToolInterface } from '@langchain/core/tools'
import type { BaseCheckpointSaver } from '@langchain/langgraph'
import {
  CompositeBackend,
  createFilesystemMiddleware,
  createPatchToolCallsMiddleware,
  createSkillsMiddleware,
  createSummarizationMiddleware,
  createUnsupportedContentMiddleware,
  FilesystemBackend,
  StateBackend,
} from 'deepagents'
import { createAgent, createMiddleware, humanInTheLoopMiddleware, todoListMiddleware } from 'langchain'
import { agentContextSchema } from '../schemas.js'
import { askUserTool } from '../tools/ask-user.js'
import { adaptAgentModelHistory, createAgentModel } from './model.js'
import type { AgentModelConfig } from './model.js'

/** 需要用户反馈的工具。 */
export const GATED_TOOLS = new Set<string>(['delete', askUserTool.name])

/** 技能目录路径和配置。 */
const skillsPath = '/skills/'
const skillsBackend = new FilesystemBackend({
  rootDir: fileURLToPath(new URL('../skills/', import.meta.url)),
  virtualMode: true,
})

/** 显式组装单一业务助手及其工具和中间件。 */
export function createChatAgent(
  config: AgentModelConfig,
  checkpointer: BaseCheckpointSaver,
  tools: StructuredToolInterface[]
) {
  const backend = new CompositeBackend(new StateBackend(), {
    [skillsPath]: skillsBackend,
  })

  return createAgent({
    model: createAgentModel(config),
    checkpointer,
    tools,
    contextSchema: agentContextSchema,
    systemPrompt: [
      '你是Vivy后台系统的企业助手。默认使用中文和清晰的Markdown。',
      '帮助用户分析问题、拆解任务、整理方案和撰写内容。复杂任务可规划并使用工作文件，由当前助手直接完成。',
      '工作文件仅属于当前对话，不是用户电脑上的文件。',
      '业务查询、外部读取和写入以本轮可用的工具为准。',
      '没有成功的工具结果时，不能宣称查询了真实业务数据、检索了内部资料或执行了外部操作。',
      '互不依赖的读取可以在同一轮一起调用；需要用户确认或写入的操作每次只调用一个，等结果返回后再继续。',
    ].join('\n'),
    middleware: [
      // 工作文件保存在会话图状态中，内置技能目录只读。
      createFilesystemMiddleware({
        backend,
        permissions: [{ operations: ['write'], paths: ['/skills', '/skills/**'], mode: 'deny' }],
      }),
      // 向模型提供技能名称和用途，由模型按需读取完整说明。
      createSkillsMiddleware({ backend, sources: [skillsPath] }),
      // 上下文超限时转存旧消息并生成摘要。
      createSummarizationMiddleware({ backend }),
      // 补齐缺失的工具结果，保证调用与结果成对。
      createPatchToolCallsMiddleware(),
      // 仅本次请求剔除模型不支持的内容块。
      createUnsupportedContentMiddleware(),
      // 提供待办任务规划工具。
      todoListMiddleware(),
      // 跨供应商历史适配，只改本次请求副本。
      createMiddleware({
        name: 'ChatModelHistory',
        wrapModelCall: (request, handler) => {
          return handler({
            ...request,
            messages: adaptAgentModelHistory(request.messages, config.provider),
          })
        },
      }),
      // 涉及用户反馈的一轮只执行第一个工具，其余补未执行结果，交给下一轮重新调用。
      // v2 按 tool_call_id 过滤已有结果的调用，因此保留原 tool_calls 即可，无需改写模型消息。
      createMiddleware({
        name: 'ChatInteractionGate',
        afterModel: ({ messages }) => {
          const message = messages.at(-1)
          if (!AIMessage.isInstance(message)) return

          const calls = (message.tool_calls ?? []).filter((call) => call.id)
          if (!calls.some((call) => GATED_TOOLS.has(call.name))) return

          const deferred = calls.slice(1)
          if (!deferred.length) return

          return {
            messages: deferred.map(
              (call) =>
                new ToolMessage({
                  tool_call_id: call.id!,
                  name: call.name,
                  content:
                    '本轮未执行：需要用户反馈时每轮只执行一个工具。收到第一个工具的结果后，如仍需要，请重新调用。',
                })
            ),
          }
        },
      }),
      // 人工交互中间件，在需要用户反馈的工具执行前暂停，收到结果后继续运行。
      humanInTheLoopMiddleware({
        interruptMode: 'per_call',
        interruptOn: {
          delete: {
            allowedDecisions: ['approve', 'reject'],
            description: (call) => {
              return `删除工作文件 ${JSON.stringify(call.args.file_path)}。如果该路径是目录，目录内的文件也会被删除。`
            },
          },
          [askUserTool.name]: {
            allowedDecisions: ['respond'],
            description: '需要用户补充信息',
          },
        },
      }),
    ] as const,
  })
}
