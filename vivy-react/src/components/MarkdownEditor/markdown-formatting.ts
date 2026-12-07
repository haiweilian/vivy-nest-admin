import { Extension } from '@tiptap/core'
import { Highlight } from '@tiptap/extension-highlight'
import { Subscript } from '@tiptap/extension-subscript'
import { Superscript } from '@tiptap/extension-superscript'
import { StarterKit } from '@tiptap/starter-kit'

const textAlignments = ['left', 'center', 'right', 'justify']

/** 识别 Markdown 中带对齐样式的 HTML 段落和标题，恢复 Tiptap 节点的 textAlign 属性。 */
const AlignedText = Extension.create({
  name: 'alignedText',
  markdownTokenizer: {
    name: 'alignedText',
    level: 'block',
    start: (source) => source.search(/^<(?:p|h[1-6]) style="text-align: /m),
    // 标签内部仍按行内 Markdown 分词，保留粗体、链接等格式。
    tokenize(source, _tokens, lexer) {
      const match = /^<(p|h[1-6]) style="text-align: (left|center|right|justify)">([\s\S]*?)<\/\1>[ \t]*(?:\n|$)/.exec(
        source
      )
      if (!match) return
      const [raw, tag, textAlign, text] = match
      return { type: 'alignedText', raw, tag, textAlign, tokens: lexer.inlineTokens(text) }
    },
  },
  parseMarkdown(token, helpers) {
    const attrs = { textAlign: token.textAlign }
    const content = helpers.parseInline(token.tokens ?? [])
    return token.tag === 'p'
      ? helpers.createNode('paragraph', attrs, content)
      : helpers.createNode('heading', { ...attrs, level: Number(token.tag.slice(1)) }, content)
  },
})

/** 在 StarterKit 中配对注册对齐块的序列化规则和解析器，让对齐方式随 Markdown 保存和恢复。 */
export const MarkdownStarterKit = StarterKit.extend({
  addExtensions() {
    return [
      ...(this.parent?.() ?? []).map((extension) => {
        if (extension.name !== 'paragraph' && extension.name !== 'heading') return extension

        return extension.extend({
          renderMarkdown(node, helpers, context) {
            // 带有效对齐属性的段落和标题用 HTML 保存，其余沿用原有 Markdown 输出。
            const textAlign = node.attrs?.textAlign
            if (!textAlignments.includes(textAlign)) return this.parent?.(node, helpers, context) ?? ''

            const tag = node.type === 'heading' ? `h${node.attrs?.level}` : 'p'
            return `<${tag} style="text-align: ${textAlign}">${helpers.renderChildren(node.content ?? [])}</${tag}>`
          },
        })
      }),
      AlignedText,
    ]
  },
})

/** 使用 <mark> 保存和恢复高亮，通过可选的 data-color 保留选中的颜色。 */
export const MarkdownHighlight = Highlight.extend({
  renderMarkdown(node, helpers) {
    const color = node.attrs?.color
    const attribute = isHighlightColor(color) ? ` data-color="${color}"` : ''
    return `<mark${attribute}>${helpers.renderChildren(node)}</mark>`
  },
  markdownTokenizer: {
    name: 'highlight',
    level: 'inline',
    start: (source) => source.search(/<mark[ >]/i),
    tokenize(source, _tokens, lexer) {
      const match = /^<mark(?: data-color="([^"]+)")?>([\s\S]+?)<\/mark>/i.exec(source)
      if (!match) return
      const [raw, color, text] = match
      return { type: 'highlight', raw, color, tokens: lexer.inlineTokens(text) }
    },
  },
  parseMarkdown(token, helpers) {
    return helpers.applyMark('highlight', helpers.parseInline(token.tokens ?? []), {
      color: isHighlightColor(token.color) ? token.color : null,
    })
  },
})

/** 校验颜色是否为允许写入和读取的编辑器主题变量。 */
function isHighlightColor(color: unknown): color is string {
  return typeof color === 'string' && /^var\(--tt-(?:bg-color|color-highlight-[a-z]+)\)$/.test(color)
}

/** 将下标序列化为 Markdown 中的 <sub> 标签。 */
export const MarkdownSubscript = Subscript.extend({
  renderMarkdown: (node, helpers) => `<sub>${helpers.renderChildren(node)}</sub>`,
})

/** 将上标序列化为 Markdown 中的 <sup> 标签。 */
export const MarkdownSuperscript = Superscript.extend({
  renderMarkdown: (node, helpers) => `<sup>${helpers.renderChildren(node)}</sup>`,
})
