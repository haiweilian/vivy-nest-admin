import { tool } from 'langchain'
import * as z from 'zod'
import { agentQuestionSchema } from '../schemas.js'

export const askUserSchema = z.object({
  questions: z.array(agentQuestionSchema).min(1).describe('需要用户回答的问题，每道题包含问题内容和推荐选项'),
})

/** 由人工交互中间件暂停并把用户答案作为工具结果返回。 */
export const askUserTool = tool(
  () => {
    throw new Error('询问工具需要等待用户回答')
  },
  {
    name: 'ask_user',
    metadata: { title: '询问用户信息' },
    description: '向用户询问完成任务所需的信息。可一次提出多个相关问题，用户可以选择推荐选项或自行输入。',
    schema: askUserSchema,
  }
)
