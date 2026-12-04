import { MCPAdapter } from '@langchain/mcp-adapters'
import type { MCPAdapterConfig } from '@langchain/mcp-adapters'
import { TokenConstants } from '@vivy-common/core'
import { tool } from 'langchain'
import * as z from 'zod'

const MCP_REQUEST_TIMEOUT_MS = 30_000

/** 为本轮聊天创建 MCP 连接，只有 System 服务使用当前用户的登录态。 */
export function createMcp(
  servers: MCPAdapterConfig['servers'],
  token: string,
  onConnectionError: MCPAdapterConfig['onConnectionError']
) {
  const system = servers.system
  if (system && !('command' in system)) {
    const headers = new Headers(system.headers)
    headers.set(TokenConstants.AUTHENTICATION, TokenConstants.PREFIX + token)
    servers = {
      ...servers,
      system: {
        ...system,
        url: process.env.SYSTEM_MCP_URL ?? system.url,
        headers: Object.fromEntries(headers),
      },
    }
  }

  return new MCPAdapter({
    servers: Object.fromEntries(
      Object.entries(servers).map(([name, server]) => [
        name,
        server.mode === 'legacy' || server.transport === 'sse' ? server : { ...server, elicitation: false },
      ])
    ),
    onConnectionError,
    defaultToolTimeout: MCP_REQUEST_TIMEOUT_MS,
    afterToolCall: ({ result: [content, artifact] }) => {
      const structured = artifact.find((item) => item.type === 'mcp_structured_content')
      if (
        !structured ||
        (typeof content === 'string' ? content.trim() : content.some((block) => block.type === 'text'))
      ) {
        return
      }

      const text = JSON.stringify(structured.data)
      return {
        result: [typeof content === 'string' ? text : [...content, { type: 'text', text }], artifact],
      }
    },
  })
}

/** 远端工具由适配器发现，资源和提示词通过同一连接按需读取。 */
export async function loadMcpTools(mcp: MCPAdapter) {
  const tools = await mcp.listTools()
  const servers = Object.keys(mcp.config.servers)
  if (!servers.length) return tools

  const serverSchema = z.enum(servers).describe('MCP 服务名称')
  const getClient = async (server: string) => {
    const client = await mcp.getClient(server)
    if (!client) throw new Error(`MCP 服务 ${server} 不可用`)
    return client
  }

  return [
    ...tools,
    tool(
      async ({ server, templates }, config) => {
        const client = await getClient(server)
        const options = { signal: config.signal, timeout: MCP_REQUEST_TIMEOUT_MS }
        if (templates) return (await client.listResourceTemplates(undefined, options)).resourceTemplates
        return (await client.listResources(undefined, options)).resources
      },
      {
        name: 'mcp_list_resources',
        metadata: { label: '列出资源' },
        description: '列出指定 MCP 服务的资源，或列出需要填充参数的资源 URI 模板。',
        schema: z.object({ server: serverSchema, templates: z.boolean().optional().describe('列出资源 URI 模板') }),
      }
    ),
    tool(
      async ({ server, uri }, config) => {
        const client = await getClient(server)
        const { contents } = await client.readResource(
          { uri },
          { signal: config.signal, timeout: MCP_REQUEST_TIMEOUT_MS }
        )
        return contents
      },
      {
        name: 'mcp_read_resource',
        metadata: { label: '读取资源' },
        description: '读取指定 MCP 服务的资源，使用列表返回的 URI 或根据资源模板填充后的 URI。',
        schema: z.object({ server: serverSchema, uri: z.string() }),
      }
    ),
    tool(
      async ({ server }, config) => {
        const client = await getClient(server)
        const { prompts } = await client.listPrompts(undefined, {
          signal: config.signal,
          timeout: MCP_REQUEST_TIMEOUT_MS,
        })
        return prompts
      },
      {
        name: 'mcp_list_prompts',
        metadata: { label: '列出提示词模板' },
        description: '按用户要求列出指定 MCP 服务提供的提示词模板及参数。',
        schema: z.object({ server: serverSchema }),
      }
    ),
    tool(
      async ({ server, name, arguments: args }, config) => {
        const client = await getClient(server)
        const { description, messages } = await client.getPrompt(
          { name, arguments: args },
          { signal: config.signal, timeout: MCP_REQUEST_TIMEOUT_MS }
        )
        return { description, messages }
      },
      {
        name: 'mcp_get_prompt',
        metadata: { label: '获取提示词模板' },
        description: '按用户要求获取指定 MCP 提示词，用该提示词的参数填充模板。',
        schema: z.object({
          server: serverSchema,
          name: z.string(),
          arguments: z.record(z.string(), z.string()).optional(),
        }),
      }
    ),
  ]
}
