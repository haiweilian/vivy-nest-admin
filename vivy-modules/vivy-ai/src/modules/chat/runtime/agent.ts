import type { BaseCheckpointSaver } from '@langchain/langgraph'
import {
  createFilesystemMiddleware,
  createPatchToolCallsMiddleware,
  createSummarizationMiddleware,
  createUnsupportedContentMiddleware,
  StateBackend,
} from 'deepagents'
import { createAgent, createMiddleware, todoListMiddleware } from 'langchain'
import { agentContextSchema } from '../schemas.js'
import { adaptAgentModelHistory, createAgentModel } from './model.js'
import type { AgentModelConfig } from './model.js'

/** 显式组装单一业务助手，只注册规划、工作文件与必要的上下文中间件 */
export function createChatAgent(config: AgentModelConfig, checkpointer: BaseCheckpointSaver) {
  const backend = new StateBackend()

  return createAgent({
    model: createAgentModel(config),
    checkpointer,
    contextSchema: agentContextSchema,
    systemPrompt: [
      '你是Vivy后台系统的企业助手。默认使用中文和清晰的Markdown。',
      '帮助用户分析问题、拆解任务、整理方案和撰写内容。复杂任务可规划并使用工作文件，由当前助手直接完成。',
      '工作文件仅属于当前对话，不是用户电脑上的文件。',
      '目前尚未接入业务数据库查询、知识库检索、网页浏览或外部写入工具。',
      '没有成功的工具结果时，不能宣称查询了真实业务数据、检索了内部资料或执行了外部操作。',
    ].join('\n'),
    middleware: [
      // 工作文件工具，读写当前会话图状态。
      createFilesystemMiddleware({ backend }),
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
    ] as const,
  })
}
