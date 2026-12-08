import {
  DeleteOutlined,
  EditOutlined,
  FileAddOutlined,
  FileTextOutlined,
  MoreOutlined,
  PlusOutlined,
  SearchOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import { App, Button, Dropdown, Empty, Input, Modal, Tree } from 'antd'
import type { DataNode } from 'antd/es/tree'
import { useMemo, useRef, useState } from 'react'
import { addDocSpacePage, deleteDocSpacePage, moveDocSpacePage, updateDocSpacePage } from '@/apis/docs/space'
import type { DocSpacePageNode } from '@/apis/docs/space'

interface PageTreeProps {
  spaceId: string
  pages: DocSpacePageNode[]
  activeId?: string
  onSelect: (pageId: string) => void
  onReload: (selectId?: string) => void
}

interface PromptState {
  type: 'create' | 'rename'
  pageId?: string
  parentId?: string
  value: string
}

const PageTree: React.FC<PageTreeProps> = ({ spaceId, pages, activeId, onSelect, onReload }) => {
  const { message, modal } = App.useApp()
  const [prompt, setPrompt] = useState<PromptState>()
  const [search, setSearch] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const directoryInputRef = useRef<HTMLInputElement>(null)
  const uploadParentIdRef = useRef('0')
  const keyword = search.trim().toLocaleLowerCase()
  const matches = keyword ? pages.filter(({ pageTitle }) => pageTitle.toLocaleLowerCase().includes(keyword)) : []

  /**
   * 将扁平页面组装为树
   */
  const treeData = useMemo(() => {
    const map = new Map<string, DataNode & { parentId: string; pageSort: number }>()
    pages.forEach((page) => {
      map.set(page.pageId, {
        key: page.pageId,
        title: page.pageTitle,
        parentId: page.parentId,
        pageSort: page.pageSort,
        children: [],
      })
    })
    const roots: DataNode[] = []
    map.forEach((node) => {
      const parent = map.get(node.parentId)
      if (parent) {
        parent.children!.push(node)
      } else {
        roots.push(node)
      }
    })
    const sortNodes = (nodes: DataNode[]) => {
      nodes.sort((a, b) => {
        const left = map.get(a.key as string)?.pageSort ?? 0
        const right = map.get(b.key as string)?.pageSort ?? 0
        return left - right
      })
      nodes.forEach((node) => node.children?.length && sortNodes(node.children))
    }
    sortNodes(roots)
    return roots
  }, [pages])

  /**
   * 打开输入框
   * @param state 输入框状态
   */
  const openPrompt = (state: PromptState) => {
    setPrompt(state)
  }

  /**
   * 打开文档文件选择器
   * @param parentId 导入文档的父页面
   * @param directory 是否选择整个目录
   */
  const openUpload = (parentId: string, directory = false) => {
    uploadParentIdRef.current = parentId
    const input = directory ? directoryInputRef.current : fileInputRef.current
    if (directory && input) input.setAttribute('webkitdirectory', '')
    input?.click()
  }

  /**
   * 导入 Markdown 或纯文本文件，并按目录结构创建子文档
   */
  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length) return

    const documents = files.filter((file) => /\.(md|markdown|txt)$/i.test(file.name))
    if (!documents.length) {
      message.warning('请选择 Markdown 或 TXT 文档')
      return
    }
    if (documents.length !== files.length) message.warning('已跳过不支持的文件，仅导入 Markdown 和 TXT')

    try {
      const parentIds = new Map<string, string>()
      const rootParentId = uploadParentIdRef.current
      for (const file of documents) {
        const relativePath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
        const segments = relativePath.split('/').filter(Boolean)
        const fileName = segments.pop() || file.name
        let parentId = rootParentId
        let path = ''

        for (const folder of segments) {
          path = path ? `${path}/${folder}` : folder
          const key = `${rootParentId}/${path}`
          let folderId = parentIds.get(key)
          if (!folderId) {
            folderId = await addDocSpacePage({ spaceId, parentId, pageTitle: folder })
            parentIds.set(key, folderId)
          }
          parentId = folderId
        }

        const pageTitle = fileName.replace(/\.(md|markdown|txt)$/i, '') || fileName
        const content = await file.text()
        await addDocSpacePage({ spaceId, parentId, pageTitle, content })
      }
      message.success(`已导入 ${documents.length} 篇文档`)
      onReload()
    } catch {
      // 请求层已提示错误，刷新目录以展示已成功导入的部分。
      onReload()
    }
  }

  /**
   * 提交输入框
   */
  const handlePromptOk = async () => {
    if (!prompt) return
    const value = prompt.value.trim()
    if (!value) {
      message.warning('请输入文档标题')
      return
    }
    if (prompt.type === 'create') {
      const pageId = await addDocSpacePage({ spaceId, parentId: prompt.parentId, pageTitle: value })
      message.success('文档已创建')
      onReload(pageId)
    } else if (prompt.pageId) {
      const page = pages.find((item) => item.pageId === prompt.pageId)
      await updateDocSpacePage(prompt.pageId, { pageTitle: value, content: undefined })
      message.success('文档已重命名')
      onReload(page ? page.pageId : undefined)
    }
    setPrompt(undefined)
  }

  /**
   * 删除页面
   * @param page 页面
   */
  const handleDelete = (page: DocSpacePageNode) => {
    modal.confirm({
      title: `删除「${page.pageTitle}」？`,
      content: '删除后无法恢复，该文档下的所有子文档及其分享链接也会一并删除。',
      okButtonProps: { danger: true },
      onOk: async () => {
        await deleteDocSpacePage(page.pageId)
        message.success('文档已删除')
        onReload()
      },
    })
  }

  /**
   * 拖拽调整层级与顺序
   */
  const handleDrop = async (info: any) => {
    const dragId = info.dragNode.key as string
    const dropId = info.node.key as string
    if (dragId === dropId) return

    const dragPage = pages.find((item) => item.pageId === dragId)
    const dropPage = pages.find((item) => item.pageId === dropId)
    if (!dragPage || !dropPage) return

    let parentId: string
    let siblings: DocSpacePageNode[]

    if (!info.dropToGap) {
      // 放到节点内部，作为子页面
      parentId = dropId
      siblings = pages.filter((item) => item.parentId === parentId && item.pageId !== dragId)
      siblings.push(dragPage)
    } else {
      // 放到节点前后，同级排序
      parentId = dropPage.parentId
      siblings = pages
        .filter((item) => item.parentId === parentId && item.pageId !== dragId)
        .sort((a, b) => a.pageSort - b.pageSort)
      const index = siblings.findIndex((item) => item.pageId === dropId)
      const insertAt = info.dropPosition > 0 ? index + 1 : index
      siblings.splice(insertAt, 0, dragPage)
    }

    try {
      for (let i = 0; i < siblings.length; i++) {
        await moveDocSpacePage(siblings[i].pageId, { parentId, pageSort: i + 1 })
      }
      message.success('已调整顺序')
      onReload(dragId)
    } catch {
      onReload()
    }
  }

  /**
   * 渲染节点标题
   */
  const titleRender = (node: DataNode) => {
    const page = pages.find((item) => item.pageId === node.key)
    if (!page) return node.title as React.ReactNode
    return (
      <span className="docs-tree-title">
        <FileTextOutlined />
        <span className="docs-tree-title-text" title={page.pageTitle}>
          {page.pageTitle}
        </span>
        <Dropdown
          trigger={['click']}
          menu={{
            items: [
              {
                key: 'create',
                icon: <FileAddOutlined />,
                label: '新建文档',
                onClick: () => openPrompt({ type: 'create', parentId: page.pageId, value: '' }),
              },
              {
                key: 'upload',
                icon: <UploadOutlined />,
                label: '上传文档',
                onClick: () => openUpload(page.pageId),
              },
              {
                key: 'rename',
                icon: <EditOutlined />,
                label: '重命名',
                onClick: () => openPrompt({ type: 'rename', pageId: page.pageId, value: page.pageTitle }),
              },
              {
                key: 'delete',
                icon: <DeleteOutlined />,
                label: '删除',
                danger: true,
                onClick: () => handleDelete(page),
              },
            ],
          }}
        >
          <Button
            type="text"
            size="small"
            className="docs-tree-more"
            icon={<MoreOutlined />}
            aria-label={`${page.pageTitle}的操作`}
            onClick={(e) => e.stopPropagation()}
          />
        </Dropdown>
      </span>
    )
  }

  return (
    <div className="docs-tree">
      {pages.length > 0 && (
        <Input
          className="docs-tree-search"
          prefix={<SearchOutlined />}
          placeholder="搜索文档"
          aria-label="搜索文档"
          allowClear
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <input ref={fileInputRef} type="file" accept=".md,.markdown,.txt" multiple hidden onChange={handleUpload} />
      <input ref={directoryInputRef} type="file" accept=".md,.markdown,.txt" multiple hidden onChange={handleUpload} />
      <div className="docs-tree-header">
        <span>文档目录</span>
        <Dropdown
          trigger={['click']}
          menu={{
            items: [
              { key: 'create', icon: <FileAddOutlined />, label: '新建文档' },
              { key: 'file', icon: <UploadOutlined />, label: '上传文档' },
              { key: 'directory', icon: <UploadOutlined />, label: '上传目录' },
            ],
            onClick: ({ key }) => {
              if (key === 'create') openPrompt({ type: 'create', parentId: '0', value: '' })
              if (key === 'file') openUpload('0')
              if (key === 'directory') openUpload('0', true)
            },
          }}
        >
          <Button type="text" size="small" icon={<PlusOutlined />} title="添加或上传文档" aria-label="添加或上传文档" />
        </Dropdown>
      </div>

      {pages.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有文档">
          <Button type="primary" size="small" onClick={() => openPrompt({ type: 'create', parentId: '0', value: '' })}>
            新建第一篇文档
          </Button>
        </Empty>
      ) : (
        <>
          <div hidden={!!keyword}>
            <Tree
              blockNode
              draggable={{ icon: false }}
              defaultExpandAll
              selectedKeys={activeId ? [activeId] : []}
              treeData={treeData}
              titleRender={titleRender}
              onSelect={(_, { node }) => onSelect(String(node.key))}
              onDrop={handleDrop}
            />
          </div>
          {keyword &&
            (matches.length ? (
              <Tree
                blockNode
                selectedKeys={activeId ? [activeId] : []}
                treeData={matches.map(({ pageId, pageTitle }) => ({ key: pageId, title: pageTitle }))}
                titleRender={titleRender}
                onSelect={(_, { node }) => onSelect(String(node.key))}
              />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有匹配的文档" />
            ))}
        </>
      )}

      <Modal
        title={prompt?.type === 'create' ? '新建文档' : '重命名文档'}
        open={!!prompt}
        okText="确定"
        cancelText="取消"
        onOk={handlePromptOk}
        onCancel={() => setPrompt(undefined)}
        afterOpenChange={(open) => {
          if (open) {
            // 自动聚焦输入框
            setTimeout(() => {
              const input = document.querySelector('.docs-prompt-input input') as HTMLInputElement
              input?.focus()
              input?.select()
            }, 50)
          }
        }}
      >
        <Input
          className="docs-prompt-input"
          value={prompt?.value}
          placeholder="请输入文档标题"
          maxLength={200}
          onChange={(e) => setPrompt((prev) => (prev ? { ...prev, value: e.target.value } : prev))}
          onPressEnter={handlePromptOk}
        />
      </Modal>
    </div>
  )
}

export default PageTree
