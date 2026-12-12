import dayjs from 'dayjs'

/**
 * 把不同格式的时间转换为同一时刻
 * 无偏移的按本地时间，带 Z 或时区偏移的按绝对时刻；无法解析时退回 epoch，避免调用方抛错
 */
export function parseDateTime(value?: string | null) {
  if (!value) return new Date(0)
  const date = dayjs(value)
  return date.isValid() ? date.toDate() : new Date(0)
}

/** 格式化为 yyyy-MM-dd，与后端 DateUtils.formatDate 保持一致 */
export function formatDate(value?: string | null) {
  if (!value) return ''
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD') : ''
}

/** 格式化为 yyyy-MM-dd HH:mm:ss，与后端 DateUtils.formatDateTime 保持一致 */
export function formatDateTime(value?: string | Date | null) {
  if (!value) return ''
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : ''
}
