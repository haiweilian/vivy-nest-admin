import { DateUtils } from '@vivy-common/core'
import * as z from 'zod'
import type { AgentPart, AgentRunStatus } from '../schemas.js'

type AgentToolPart = Extract<AgentPart, { type: 'tool' }>

type ToolResult = Pick<AgentToolPart, 'output' | 'artifact'> & { failed: boolean }

type ToolLabelSource = { name: string; metadata?: Record<string, unknown> }

const MAX_TOOL_OUTPUT_CHARS = 16_000

/** 中间件提供的内置工具展示文案。 */
const builtinToolLabels: Record<string, string> = {
  write_todos: '任务规划',
  ls: '查看工作文件',
  read_file: '读取工作文件',
  write_file: '创建工作文件',
  edit_file: '编辑工作文件',
  delete: '删除工作文件',
  glob: '查找工作文件',
  grep: '搜索工作内容',
}

/** 只将对象内容交给框架事件读取逻辑，其他值按空记录处理。 */
export function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

/** 框架事件可能传入序列化 JSON；普通输出文本解析失败时保持原文。 */
function parseJSON(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value
  }

  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

/** 限制工具展示文本大小，长结果保留明确的截取说明，结构化 artifact 独立存储。 */
function limitOutput(text: string) {
  return text.length <= MAX_TOOL_OUTPUT_CHARS
    ? text
    : `${text.slice(0, MAX_TOOL_OUTPUT_CHARS)}\n…（结果过长，已截取前 16000 字符）`
}

/** 只提取公开文本块，不把 reasoning 或工具参数混入正文。 */
export function readTextContent(value: unknown): string {
  if (typeof value === 'string') {
    return value
  }

  if (Array.isArray(value)) {
    return value.map((item) => readTextContent(item)).join('')
  }

  const block = asRecord(value)
  return typeof block.text === 'string' ? block.text : readTextContent(block.content ?? '')
}

/** v3 工具参数可能是 JSON 字符串；在框架边界统一转为可存储的结构。 */
export function readToolInput(value: unknown): NonNullable<AgentToolPart['input']> {
  const parsed = z.record(z.string(), z.json()).safeParse(asRecord(parseJSON(value)))
  return parsed.success ? parsed.data : {}
}

/** 工具返回可能是 ToolMessage 或序列化的 Command，只提取可展示输出与工具显式返回的 artifact。 */
export function readToolResult(value: unknown): ToolResult {
  const parsed = parseJSON(value)
  const output = asRecord(parsed)

  // Command 可能包含多条工具消息，合并可展示输出，并保留所有明确返回的artifact。
  if (output.lg_name === 'Command') {
    const messages = asRecord(output.update).messages
    const results = Array.isArray(messages) ? messages.map(readToolResult) : []
    const artifacts = results.flatMap((result) => (result.artifact === undefined ? [] : [result.artifact]))

    return {
      output: limitOutput(
        results
          .map((result) => result.output)
          .filter(Boolean)
          .join('\n')
      ),
      failed: results.some((result) => result.failed),
      ...(artifacts.length ? { artifact: artifacts.length === 1 ? artifacts[0] : artifacts } : {}),
    }
  }

  // 标准 ToolMessage 与框架序列化对象分别从自身或 kwargs 读取，普通字符串仍按正文处理。
  const message = output.kwargs === undefined ? output : asRecord(output.kwargs)
  const content = message.content ?? (typeof parsed === 'string' || Array.isArray(parsed) ? parsed : undefined)
  const artifact = z.json().safeParse(message.artifact)

  return {
    output: limitOutput(content === undefined ? (JSON.stringify(parsed) ?? '') : readTextContent(content)),
    failed: message.status === 'error',
    ...(artifact.success ? { artifact: artifact.data } : {}),
  }
}

/** 收尾仍在执行的过程步骤，保留已完成步骤的原始状态。 */
export function finishAgentParts(
  parts: AgentPart[],
  status: Exclude<AgentRunStatus, 'running'>,
  finishedAt = DateUtils.formatDateTime()
): AgentPart[] {
  return parts.map((part) => {
    if (part.type === 'approval' || part.type === 'question') {
      return status !== 'completed' && part.status === 'waiting' ? { ...part, status: 'cancelled' } : part
    }

    if (part.type === 'text' || part.type === 'todos' || part.status !== 'running') {
      return part
    }

    return {
      ...part,
      status,
      ...(part.type === 'reasoning' ? { finishedAt } : {}),
    }
  })
}

/** 找出当前等待用户反馈的内容段，审批与询问互斥，同一时刻最多一个。 */
export function pendingInteraction(parts: AgentPart[]) {
  return parts.find((part) => (part.type === 'approval' || part.type === 'question') && part.status === 'waiting')
}

/** 以实际调用名汇总内置、本地和 MCP 工具的中文展示文案。 */
export function collectToolLabels(tools: readonly ToolLabelSource[]) {
  const labels = new Map(Object.entries(builtinToolLabels))
  for (const { name, metadata } of tools) {
    const candidates = [metadata?.title, asRecord(metadata?.annotations).title]
    const label = candidates.find(
      (value): value is string => typeof value === 'string' && /\p{Script=Han}/u.test(value)
    )
    if (label) {
      labels.set(name, label.trim())
    }
  }
  return labels
}
