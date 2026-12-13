import { tool } from 'langchain'
import * as z from 'zod'
import type { KnowledgeService } from '../../knowledge/knowledge.service.js'

/** 在共享知识库中检索并返回可引用片段。 */
export function createKnowledgeTool(knowledge: KnowledgeService, signal: AbortSignal) {
  return tool(
    async ({ query }) => {
      try {
        const matches = await knowledge.search(query, signal)
        return JSON.stringify(matches)
      } catch {
        signal.throwIfAborted()
        return JSON.stringify({ error: '知识库检索暂不可用' })
      }
    },
    {
      name: 'search_knowledge',
      metadata: { title: '知识检索' },
      description: '在共享知识库中查找资料，返回文档标题和相关片段。仅针对缺失的信息补充检索，避免重复或近义查询。',
      schema: z.object({ query: z.string().trim().min(1).max(480) }),
    }
  )
}
