import { Module } from '@nestjs/common'
import { McpModule as NestMcpModule } from '@nestjs/mcp'
import { LoginLogModule } from '../monitor/login-log/login-log.module.js'
import { OperLogModule } from '../monitor/oper-log/oper-log.module.js'
import { DemoPrompt } from './demo.prompt.js'
import { DemoResource } from './demo.resource.js'
import { DemoTool } from './demo.tool.js'
import { LoginLogTool } from './tools/login-log.tool.js'
import { OperLogTool } from './tools/oper-log.tool.js'

@Module({
  imports: [
    NestMcpModule.forRoot({
      name: 'vivy-system',
      version: '1.0.0',
      description: '提供 Vivy 系统的工具、资源和提示词模板。',
      path: 'mcp',
    }),
    OperLogModule,
    LoginLogModule,
  ],
  providers: [DemoTool, DemoPrompt, DemoResource, OperLogTool, LoginLogTool],
})
export class McpModule {}
