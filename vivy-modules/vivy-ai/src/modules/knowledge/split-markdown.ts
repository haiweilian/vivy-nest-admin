/** 按标题和段落分片，超长段落按长度拆分。 */
export function splitMarkdown(markdown: string) {
  const chunks: { heading: string | null; content: string }[] = []
  const headings: string[] = []
  const maxLength = 400
  const maxHeadingLength = 200
  let buffer = ''
  let fence: string | undefined

  function flush() {
    const content = buffer.trim()
    if (content) chunks.push({ heading: headings.filter(Boolean).join(' / ') || null, content })
    buffer = ''
  }

  for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    const heading = !fence && /^ {0,3}(#{1,6})[ \t]+(.+)$/.exec(line)
    if (heading) {
      flush()
      headings.length = heading[1].length
      headings[heading[1].length - 1] = heading[2].trim().slice(0, maxHeadingLength)
      if (heading[2].length <= maxHeadingLength) continue
    }
    if (fenceMatch && !fence) {
      fence = fenceMatch[1]
    } else if (
      fenceMatch &&
      fence &&
      fenceMatch[1][0] === fence[0] &&
      fenceMatch[1].length >= fence.length &&
      !fenceMatch[2].trim()
    ) {
      fence = undefined
    }
    if (!line.trim() && !fence) flush()
    for (const character of line + '\n') {
      if (buffer.length + character.length > maxLength) flush()
      buffer += character
    }
  }
  flush()

  if (!chunks.length && headings.length) {
    chunks.push({ heading: null, content: headings.filter(Boolean).join(' / ').slice(-maxLength) })
  }
  return chunks
}
