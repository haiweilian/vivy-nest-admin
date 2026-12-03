import { ChatAnthropic } from '@langchain/anthropic'
import type { BaseMessage } from '@langchain/core/messages'
import { AIMessage } from '@langchain/core/messages'
import { ChatDeepSeek } from '@langchain/deepseek'
import { ChatOpenAI } from '@langchain/openai'
import type { AiModel } from '../../model/entities/ai-model.entity.js'

export type AgentModelConfig = Pick<AiModel, 'modelCode' | 'baseUrl' | 'secretKey'> & {
  provider: 'openai' | 'anthropic' | 'deepseek'
}

/** 供应商差异集中在模型适配层，模型凭据不进入业务 DTO 或前端 bundle。 */
export function createAgentModel(config: AgentModelConfig) {
  const common = {
    model: config.modelCode,
    apiKey: config.secretKey,
    maxRetries: 1,
    timeout: 60_000,
  }
  const configuration = config.baseUrl ? { baseURL: config.baseUrl } : undefined

  if (config.provider === 'anthropic') {
    return new ChatAnthropic({
      ...common,
      anthropicApiUrl: config.baseUrl || undefined,
      maxTokens: 4096,
    })
  }

  if (config.provider === 'deepseek') {
    return new ChatDeepSeek({
      ...common,
      configuration,
      streamUsage: false,
    })
  }

  return new ChatOpenAI({
    ...common,
    configuration,
    useResponsesApi: false,
    streamUsage: false,
  })
}

/**
 * 跨供应商继续同一会话时，只在本次模型请求的副本中保留历史正文和标准工具调用。
 * 原供应商的 thinking 签名、redacted_thinking 和专有附加字段不能发送给其他供应商；
 * 同供应商消息保持原样，checkpoint 中的思考、工具结果、规划和工作文件均不改写。
 */
export function adaptAgentModelHistory(messages: BaseMessage[], provider: AgentModelConfig['provider']): BaseMessage[] {
  return messages.map((message) => {
    if (!AIMessage.isInstance(message)) {
      return message
    }

    const metadata = message.response_metadata
    const origin = 'model_provider' in metadata ? metadata.model_provider : undefined
    if (typeof origin !== 'string' || origin === provider) {
      return message
    }

    const content =
      typeof message.content === 'string'
        ? message.content
        : message.contentBlocks
            .filter((block) => block.type === 'text')
            .map((block) => ({ type: 'text' as const, text: block.text }))

    return new AIMessage({
      id: message.id,
      name: message.name,
      content,
      tool_calls: message.tool_calls,
      invalid_tool_calls: message.invalid_tool_calls,
      response_metadata: message.response_metadata,
      usage_metadata: message.usage_metadata,
    })
  })
}
