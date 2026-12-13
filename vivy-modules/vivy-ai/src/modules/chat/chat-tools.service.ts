import { aborted } from 'node:util'
import type { StructuredToolInterface } from '@langchain/core/tools'
import type { MCPAdapter, MCPAdapterConfig } from '@langchain/mcp-adapters'
import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@vivy-common/config'
import { SecurityContext } from '@vivy-common/core'
import { AuthService } from '@vivy-common/security'
import { KnowledgeService } from '../knowledge/knowledge.service.js'
import { createMcp, loadMcpTools } from './mcp/index.js'
import { collectToolLabels } from './runtime/helpers.js'
import { localTools } from './tools/index.js'
import { createKnowledgeTool } from './tools/search-knowledge.js'

// 发现 MCP 工具的最长等待时间，单位毫秒
const MCP_DISCOVERY_TIMEOUT_MS = 5_000

@Injectable()
export class ChatToolsService {
  private logger = new Logger(ChatToolsService.name)
  private connections = new Map<string, MCPAdapter>()

  constructor(
    private config: ConfigService,
    private securityContext: SecurityContext,
    private auth: AuthService,
    private knowledge: KnowledgeService
  ) {}

  /** 加载本轮可用的工具和展示名称。 */
  async loadTools(runId: string, signal: AbortSignal) {
    const tools: StructuredToolInterface[] = [...localTools]

    const mcp = this.createMcp()
    if (mcp) {
      this.connections.set(runId, mcp)
      const mcpTools = await this.discoverMcpTools(mcp, runId, signal)
      tools.push(...mcpTools)
    }

    const knowledgeTools = await this.discoverKnowledgeTools(signal)
    tools.push(...knowledgeTools)

    return { tools, labels: collectToolLabels(tools) }
  }

  /** 关闭本轮工具使用的 MCP 连接。 */
  clearTools(runId: string) {
    const mcp = this.connections.get(runId)
    this.connections.delete(runId)
    void mcp?.close().catch(() => this.logger.warn({ message: 'MCP 连接关闭失败', runId }))
  }

  /** 使用当前用户的登录态创建本轮 MCP 连接。 */
  private createMcp() {
    const servers = this.config.get<MCPAdapterConfig['servers']>('mcp.servers', {})
    if (!Object.keys(servers).length) return
    return createMcp(servers, this.securityContext.getToken(), ({ serverName }) => {
      this.logger.warn({ message: 'MCP 服务连接或工具发现失败', serverName })
    })
  }

  /** MCP 工具发现超时后继续使用其他工具。 */
  private async discoverMcpTools(mcp: MCPAdapter, runId: string, signal: AbortSignal) {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(MCP_DISCOVERY_TIMEOUT_MS)])
    const tools = await Promise.race([loadMcpTools(mcp), aborted(deadline, mcp)])
    signal.throwIfAborted()
    if (!tools) this.logger.warn({ message: 'MCP 工具发现超时', runId })
    return tools || []
  }

  /** 用户有检索权限且存在已索引文档时，提供知识库检索工具。 */
  private async discoverKnowledgeTools(signal: AbortSignal) {
    if (!this.auth.hasPermission('ai:knowledge:use')) return []
    if (!(await this.knowledge.canSearch())) return []
    return [createKnowledgeTool(this.knowledge, signal)]
  }
}
