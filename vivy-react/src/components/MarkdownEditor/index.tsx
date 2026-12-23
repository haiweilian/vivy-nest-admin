import { ProForm, type ProFormItemProps } from '@ant-design/pro-components'
import { isNodeEmpty } from '@tiptap/core'
import { FindAndReplace } from '@tiptap/extension-find-and-replace'
import { Placeholder, Selection } from '@tiptap/extensions'
import { history } from '@tiptap/pm/history'
import { EditorContent, EditorContext, useEditor } from '@tiptap/react'
import { App, ConfigProvider, Form } from 'antd'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { uploadFile } from '@/apis/file'
import { markdownExtension, markdownExtensions } from './markdown'
import { ArrowLeftIcon } from './SimpleEditor/components/tiptap-icons/arrow-left-icon'
import { HighlighterIcon } from './SimpleEditor/components/tiptap-icons/highlighter-icon'
import { LinkIcon } from './SimpleEditor/components/tiptap-icons/link-icon'
import { ImageUploadNode } from './SimpleEditor/components/tiptap-node/image-upload-node/image-upload-node-extension'
import { BlockquoteButton } from './SimpleEditor/components/tiptap-ui/blockquote-button'
import { CodeBlockButton } from './SimpleEditor/components/tiptap-ui/code-block-button'
import {
  ColorHighlightPopover,
  ColorHighlightPopoverContent,
  ColorHighlightPopoverButton,
} from './SimpleEditor/components/tiptap-ui/color-highlight-popover'
import { HeadingDropdownMenu } from './SimpleEditor/components/tiptap-ui/heading-dropdown-menu'
import { ImageUploadButton } from './SimpleEditor/components/tiptap-ui/image-upload-button'
import { LinkPopover, LinkContent, LinkButton } from './SimpleEditor/components/tiptap-ui/link-popover'
import { ListDropdownMenu } from './SimpleEditor/components/tiptap-ui/list-dropdown-menu'
import { MarkButton } from './SimpleEditor/components/tiptap-ui/mark-button'
import { SearchAndReplace, SearchAndReplaceButton } from './SimpleEditor/components/tiptap-ui/search-and-replace'
import { TextAlignButton } from './SimpleEditor/components/tiptap-ui/text-align-button'
import { UndoRedoButton } from './SimpleEditor/components/tiptap-ui/undo-redo-button'
import { Button } from './SimpleEditor/components/tiptap-ui-primitive/button'
import { Spacer } from './SimpleEditor/components/tiptap-ui-primitive/spacer'
import { Toolbar, ToolbarGroup, ToolbarSeparator } from './SimpleEditor/components/tiptap-ui-primitive/toolbar'
import { useIsBreakpoint } from './SimpleEditor/hooks/use-is-breakpoint'
import { MAX_FILE_SIZE } from './SimpleEditor/lib/tiptap-utils'
import { MarkdownThemeContext, useMarkdownTheme } from './theme'

import './content.scss'
import './index.scss'

const SEARCH_AND_REPLACE_SCROLL_OPTIONS: ScrollIntoViewOptions = {
  block: 'nearest',
}

const editorExtensions = [
  ...markdownExtensions,
  markdownExtension,
  Placeholder.configure({ placeholder: '请输入' }),
  Selection,
  FindAndReplace.configure({ searchDebounceMs: 500, injectCSS: false }),
]

const MainToolbarContent = ({
  onHighlighterClick,
  onLinkClick,
  onSearchAndReplaceClick,
  isSearchAndReplaceOpen,
  searchAndReplaceButtonRef,
  isMobile,
}: {
  onHighlighterClick: () => void
  onLinkClick: () => void
  onSearchAndReplaceClick: () => void
  isSearchAndReplaceOpen: boolean
  searchAndReplaceButtonRef: React.RefObject<HTMLButtonElement | null>
  isMobile: boolean
}) => {
  return (
    <>
      <Spacer />

      <ToolbarGroup>
        <UndoRedoButton action="undo" />
        <UndoRedoButton action="redo" />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <HeadingDropdownMenu modal={false} levels={[1, 2, 3, 4]} />
        <ListDropdownMenu modal={false} types={['bulletList', 'orderedList', 'taskList']} />
        <BlockquoteButton />
        <CodeBlockButton />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <MarkButton type="bold" />
        <MarkButton type="italic" />
        <MarkButton type="strike" />
        <MarkButton type="code" />
        <MarkButton type="underline" />
        {!isMobile ? <ColorHighlightPopover /> : <ColorHighlightPopoverButton onClick={onHighlighterClick} />}
        {!isMobile ? <LinkPopover /> : <LinkButton onClick={onLinkClick} />}
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <MarkButton type="superscript" />
        <MarkButton type="subscript" />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <TextAlignButton align="left" />
        <TextAlignButton align="center" />
        <TextAlignButton align="right" />
        <TextAlignButton align="justify" />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <ImageUploadButton text="图片" />
      </ToolbarGroup>

      <Spacer />

      {isMobile && <ToolbarSeparator />}

      <ToolbarGroup>
        <SearchAndReplaceButton
          ref={searchAndReplaceButtonRef}
          aria-expanded={isSearchAndReplaceOpen}
          data-active-state={isSearchAndReplaceOpen ? 'on' : 'off'}
          onClick={onSearchAndReplaceClick}
        />
      </ToolbarGroup>
    </>
  )
}

const MobileToolbarContent = ({ type, onBack }: { type: 'highlighter' | 'link'; onBack: () => void }) => (
  <>
    <ToolbarGroup>
      <Button variant="ghost" aria-label="返回工具栏" onClick={onBack}>
        <ArrowLeftIcon className="tiptap-button-icon" />
        {type === 'highlighter' ? (
          <HighlighterIcon className="tiptap-button-icon" />
        ) : (
          <LinkIcon className="tiptap-button-icon" />
        )}
      </Button>
    </ToolbarGroup>

    <ToolbarSeparator />

    {type === 'highlighter' ? <ColorHighlightPopoverContent /> : <LinkContent />}
  </>
)

const EditorTools = () => {
  const isMobile = useIsBreakpoint()
  const searchButtonRef = useRef<HTMLButtonElement>(null)
  const [mobileView, setMobileView] = useState<'main' | 'highlighter' | 'link'>('main')
  const [searchOpen, setSearchOpen] = useState(false)

  const openSearch = () => {
    setMobileView('main')
    setSearchOpen(true)
  }

  const closeSearch = () => {
    setSearchOpen(false)
    searchButtonRef.current?.focus()
  }

  return (
    <>
      <Toolbar aria-label="正文工具栏">
        {!isMobile || mobileView === 'main' ? (
          <MainToolbarContent
            onHighlighterClick={() => setMobileView('highlighter')}
            onLinkClick={() => setMobileView('link')}
            onSearchAndReplaceClick={searchOpen ? closeSearch : openSearch}
            isSearchAndReplaceOpen={searchOpen}
            searchAndReplaceButtonRef={searchButtonRef}
            isMobile={isMobile}
          />
        ) : (
          <MobileToolbarContent type={mobileView} onBack={() => setMobileView('main')} />
        )}
      </Toolbar>
      <SearchAndReplace
        open={searchOpen}
        onOpen={openSearch}
        onClose={closeSearch}
        scrollIntoViewOptions={SEARCH_AND_REPLACE_SCROLL_OPTIONS}
      />
    </>
  )
}

interface MarkdownEditorProps {
  id?: string
  label?: string
  height?: CSSProperties['height']
  variant?: 'field' | 'document'
  readOnly?: boolean
  toolbarContainer?: HTMLElement | null
  value?: string
  onChange?: (value: string) => void
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false'
  'aria-required'?: boolean | 'true' | 'false'
}

export function MarkdownEditor({
  id,
  label = 'Markdown 正文',
  height = '20rem',
  variant = 'field',
  readOnly = false,
  toolbarContainer,
  value,
  onChange,
  ...aria
}: MarkdownEditorProps) {
  const { componentDisabled } = ConfigProvider.useConfig()
  const { status } = Form.Item.useStatus()
  const { message } = App.useApp()
  const themeStyle = useMarkdownTheme()
  const editable = !readOnly && !componentDisabled
  const lastValueRef = useRef(value ?? '')
  const extensions = useMemo(
    () => [
      ...editorExtensions,
      ImageUploadNode.configure({
        accept: 'image/*',
        maxSize: MAX_FILE_SIZE,
        limit: 3,
        async upload(file, _onProgress, signal) {
          if (!file.type.startsWith('image/')) throw new Error('请选择图片文件')

          const data = new FormData()
          data.append('path', 'base')
          data.append('file', file)
          const { fileUrl } = await uploadFile(data, signal)
          return fileUrl
        },
        onError: (error) => message.error(error.message || '图片上传失败'),
      }),
    ],
    [message]
  )

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    content: value ?? '',
    contentType: 'markdown',
    extensions,
    editorProps: {
      attributes: {
        ...(id && { id }),
        class: 'markdown-content',
        role: 'textbox',
        autocomplete: 'off',
        autocorrect: 'off',
        autocapitalize: 'off',
        'aria-label': label,
        'aria-multiline': 'true',
        'aria-readonly': String(!editable),
        ...(aria['aria-describedby'] && { 'aria-describedby': aria['aria-describedby'] }),
        'aria-invalid': String(aria['aria-invalid'] ?? false),
        'aria-required': String(aria['aria-required'] ?? false),
      },
    },
    onUpdate({ editor }) {
      const markdown = isNodeEmpty(editor.state.doc, { ignoreWhitespace: true }) ? '' : editor.getMarkdown()
      if (markdown === lastValueRef.current) return
      lastValueRef.current = markdown
      onChange?.(markdown)
    },
  })

  useEffect(() => {
    const content = value ?? ''
    if (!editor || lastValueRef.current === content) return

    lastValueRef.current = content
    editor
      .chain()
      .setMeta('addToHistory', false)
      .setContent(content, { contentType: 'markdown', emitUpdate: false })
      .run()

    // 放弃草稿后清除撤销记录，避免下一次编辑恢复已取消的内容。
    if (variant === 'document') {
      const historyKey = history().spec.key
      const plugin = historyKey?.get(editor.state)
      if (plugin && historyKey) {
        editor.unregisterPlugin(historyKey)
        editor.registerPlugin(plugin)
      }
    }
  }, [editor, value, variant])

  useLayoutEffect(() => {
    editor?.setEditable(editable, false)
  }, [editor, editable])

  const tools = editor && editable ? <EditorTools /> : null

  return (
    <div className="markdown-editor" data-variant={variant} data-status={status} style={themeStyle}>
      <MarkdownThemeContext value={themeStyle}>
        <EditorContext value={{ editor }}>
          {toolbarContainer ? tools && createPortal(<div style={themeStyle}>{tools}</div>, toolbarContainer) : tools}
          <EditorContent
            editor={editor}
            className="tiptap-content"
            style={variant === 'field' ? { height } : undefined}
          />
        </EditorContext>
      </MarkdownThemeContext>
    </div>
  )
}

export function ProFormMarkdownEditor({ label, ...props }: ProFormItemProps) {
  return (
    <ProForm.Item label={label} {...props}>
      <MarkdownEditor label={typeof label === 'string' ? label : undefined} />
    </ProForm.Item>
  )
}
