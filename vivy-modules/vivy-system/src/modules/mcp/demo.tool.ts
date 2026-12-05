import { Injectable } from '@nestjs/common'
import { Tool } from '@nestjs/mcp'
import * as z from 'zod'

const helloSchema = z.object({
  name: z.string().trim().min(1).describe('问候对象的名字'),
})

@Injectable()
export class DemoTool {
  /** 返回一条演示问候，用于验证 MCP 工具调用。 */
  @Tool({
    name: 'system_hello',
    annotations: { title: '获取系统问候' },
    description: '由 Vivy 系统服务返回一条问候，用于验证 MCP 调用。',
    inputSchema: helloSchema,
    outputSchema: z.object({ message: z.string() }),
  })
  hello({ name }: z.infer<typeof helloSchema>) {
    return { message: `你好，${name}！来自 Vivy System MCP。` }
  }
}
