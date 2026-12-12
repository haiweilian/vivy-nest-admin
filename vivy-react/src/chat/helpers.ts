import type { AgentMessage, AgentPart, AgentStreamEvent } from '@/apis/ai/chat/model'
import { formatDateTime, parseDateTime } from '@/utils/date'

/**
 * 合并会话历史与本地流输出，按更新时间保留同一条消息的较新版本。
 * sequence 只由服务端分配，客户端不会因为事件到达顺序改变历史排序。
 */
export function mergeAgentMessages(...groups: AgentMessage[][]) {
  const messages = new Map<string, AgentMessage>()
  for (const group of groups) {
    for (const message of group) {
      const current = messages.get(message.id)
      if (!current || parseDateTime(current.updateTime).getTime() <= parseDateTime(message.updateTime).getTime()) {
        messages.set(message.id, message)
      }
    }
  }
  return Array.from(messages.values()).sort((a, b) => a.sequence - b.sequence)
}

/**
 * 同一个 part 的增量或完整快照只更新内容，保留第一次出现的位置。
 * 因此思考、正文与工具调用在实时展示和刷新后的历史中保持同一顺序。
 */
export function applyAgentEvent(messages: AgentMessage[], event: AgentStreamEvent): AgentMessage[] {
  if (event.type === 'run.started') {
    return mergeAgentMessages(messages, [event.userMessage, event.assistantMessage])
  }

  if (event.type === 'run.finished') {
    return messages.map((message) => (message.id === event.message.id ? event.message : message))
  }

  return messages.map((message) => {
    if (message.id !== event.messageId) {
      return message
    }

    const id = event.type === 'message.part' ? event.part.id : event.partId
    const current = message.parts.find((part) => part.id === id)

    let part: AgentPart
    if (event.type === 'message.part') {
      part = event.part
    } else if (event.type === 'reasoning.delta') {
      const previous = current?.type === 'reasoning' ? current : undefined
      part = {
        type: 'reasoning',
        id,
        text: (previous?.text ?? '') + event.delta,
        status: previous?.status ?? 'running',
        startedAt: previous?.startedAt ?? formatDateTime(parseDateTime(message.updateTime)),
        ...(previous?.finishedAt ? { finishedAt: previous.finishedAt } : {}),
      }
    } else {
      const previous = current?.type === 'text' ? current : undefined
      part = {
        type: 'text',
        id,
        text: (previous?.text ?? '') + event.delta,
      }
    }

    return {
      ...message,
      parts: current ? message.parts.map((item) => (item.id === id ? part : item)) : [...message.parts, part],
      updateTime: formatDateTime(new Date()),
    }
  })
}
