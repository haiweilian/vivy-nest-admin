import { Module } from '@nestjs/common'
import { McpModule } from '@nestjs/mcp'
import { DemoPrompt } from '../../src/modules/mcp/demo.prompt.js'
import { DemoResource } from '../../src/modules/mcp/demo.resource.js'
import { DemoTool } from '../../src/modules/mcp/demo.tool.js'

@Module({
  imports: [McpModule.forRoot({ name: 'vivy-system-demo', version: '1.0.0', path: 'mcp' })],
  providers: [DemoTool, DemoResource, DemoPrompt],
})
export class DemoMcpTestModule {}
