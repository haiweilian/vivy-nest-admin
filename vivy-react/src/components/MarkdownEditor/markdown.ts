import { Image } from '@tiptap/extension-image'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { TextAlign } from '@tiptap/extension-text-align'
import { Typography } from '@tiptap/extension-typography'
import { Markdown, MarkdownManager } from '@tiptap/markdown'
import { Marked, type marked } from 'marked'
import { MarkdownHighlight, MarkdownStarterKit, MarkdownSubscript, MarkdownSuperscript } from './markdown-formatting'
import { HorizontalRule } from './SimpleEditor/components/tiptap-node/horizontal-rule-node/horizontal-rule-node-extension'

/** 复用 Tiptap 图片节点，渲染时只为 HTTP(S) 地址和站点根相对路径输出 src。 */
const MarkdownImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      src: {
        default: null,
        parseHTML: (element) => element.getAttribute('src'),
        renderHTML: ({ src }) => (/^(?:https?:\/\/|\/(?![\\/]))\S+$/i.test(src) ? { src } : {}),
      },
    }
  },
})

/** 编辑器和预览共用的内容扩展，统一节点、标记与 Markdown 转换规则。 */
export const markdownExtensions = [
  MarkdownStarterKit.configure({
    horizontalRule: false,
    link: { openOnClick: false, enableClickSelection: true },
  }),
  HorizontalRule,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  TaskList,
  TaskItem.configure({ nested: true }),
  MarkdownHighlight.configure({ multicolor: true }),
  MarkdownImage,
  Typography,
  MarkdownSuperscript,
  MarkdownSubscript,
]

/** 为每个 Markdown 管理器创建独立的 Marked 实例，隔离分词规则的注册，并启用 GFM 语法。 */
function markdownOptions() {
  return { marked: new Marked() as unknown as typeof marked, markedOptions: { gfm: true } }
}

/** 接入编辑器实例，支持读取 Markdown 内容和通过 getMarkdown() 导出。 */
export const markdownExtension = Markdown.extend({ addOptions: markdownOptions })

/** 在编辑器实例之外转换 Markdown 与 Tiptap JSON，供预览组件和验证页使用。 */
export const markdownManager = new MarkdownManager({ ...markdownOptions(), extensions: markdownExtensions })
