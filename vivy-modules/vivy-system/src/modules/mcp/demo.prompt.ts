import { Injectable } from '@nestjs/common'
import { Prompt } from '@nestjs/mcp'
import * as z from 'zod'

const reportSchema = z.object({
  subject: z.string().trim().min(1).describe('报表主题，例如工单'),
})

@Injectable()
export class DemoPrompt {
  /** 根据主题生成一条报表摘要提示词。 */
  @Prompt({
    name: 'system_report_summary',
    title: '报表摘要',
    description: '为已有报表数据生成摘要提示词。',
    argsSchema: reportSchema,
  })
  reportSummary({ subject }: z.infer<typeof reportSchema>) {
    return `请根据已取得的数据总结${subject}报表，说明总量和分类占比，注明数据所属期间。`
  }
}
