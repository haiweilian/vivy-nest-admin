import { Module } from '@nestjs/common'
import { McpModule as NestMcpModule } from '@nestjs/mcp'
import { DemoPrompt } from './demo.prompt.js'
import { DemoResource } from './demo.resource.js'
import { DemoTool } from './demo.tool.js'

@Module({
  imports: [
    NestMcpModule.forRoot({
      name: 'vivy-system',
      version: '1.0.0',
      description: '提供 Vivy 系统的工具、资源和提示词模板。',
      path: 'mcp',
    }),
  ],
  providers: [DemoTool, DemoPrompt, DemoResource],
})
export class McpModule {}
