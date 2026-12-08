import {
  DoubleLeftOutlined,
  DoubleRightOutlined,
  FileTextOutlined,
  LockOutlined,
  MenuOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { useParams, useSearchParams } from '@umijs/max'
import { Button, Empty, Grid, Input, Result, Skeleton, Splitter, Tag, Tree, theme } from 'antd'
import type { DataNode } from 'antd/es/tree'
import { useEffect, useMemo, useRef, useState } from 'react'
import { infoDocSpaceShare, infoDocSpaceSharePage } from '@/apis/docs/space'
import type { DocSpacePageDetail, DocSpacePageNode, DocSpaceShareMetaModel } from '@/apis/docs/space'
import MarkdownViewer from '@/components/MarkdownEditor/MarkdownViewer'
import DocOutline from '../editor/components/DocOutline'
import '../editor/index.scss'
import './index.scss'

/**
 * 将扁平页面组装为只读树
 * @param pages 页面节点
 * @returns 树数据
 */
const buildTree = (pages: DocSpacePageNode[]): DataNode[] => {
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
    nodes.sort((a, b) => (map.get(a.key as string)?.pageSort ?? 0) - (map.get(b.key as string)?.pageSort ?? 0))
    nodes.forEach((node) => node.children?.length && sortNodes(node.children))
  }
  sortNodes(roots)
  return roots
}

/**
 * 获取有子文档的节点，用于默认展开目录并控制层级折叠。
 * @param nodes 文档树
 * @returns 可展开节点的 key
 */
const getExpandableKeys = (nodes: DataNode[]): React.Key[] =>
  nodes.flatMap((node) => [
    ...(node.children?.length ? [node.key] : []),
    ...(node.children?.length ? getExpandableKeys(node.children) : []),
  ])

/**
 * 按标题过滤文档树，同时保留匹配文档的父级路径。
 * @param nodes 文档树
 * @param keyword 搜索词
 * @returns 过滤后的文档树
 */
const filterTree = (nodes: DataNode[], keyword: string): DataNode[] =>
  nodes.flatMap((node) => {
    const children = node.children?.length ? filterTree(node.children, keyword) : []
    const matches = String(node.title ?? '')
      .toLocaleLowerCase()
      .includes(keyword)
    if (!matches && children.length === 0) return []
    return [{ ...node, children: matches ? node.children : children }]
  })

const DocSpaceShare = () => {
  const { shareToken } = useParams<{ shareToken: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedPageIdRef = useRef(searchParams.get('pageId'))
  const screens = Grid.useBreakpoint()
  const { token } = theme.useToken()
  const scrollRef = useRef<HTMLElement>(null)

  const [meta, setMeta] = useState<DocSpaceShareMetaModel>()
  const [activeId, setActiveId] = useState<string>()
  const [page, setPage] = useState<DocSpacePageDetail>()
  const [loading, setLoading] = useState(true)
  const [sidebarWidth, setSidebarWidth] = useState(248)
  const [outlineWidth, setOutlineWidth] = useState(200)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [outlineOpen, setOutlineOpen] = useState(true)
  const [search, setSearch] = useState('')
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>()
  const [needLogin, setNeedLogin] = useState(false)
  const [invalid, setInvalid] = useState(false)

  /**
   * 加载分享元信息
   */
  useEffect(() => {
    if (!shareToken) return
    let alive = true
    infoDocSpaceShare(shareToken)
      .then((data) => {
        if (!alive) return
        setMeta(data)
        const initialPageId =
          data.scope === 'page'
            ? data.pageId
            : data.pages.some(({ pageId }) => pageId === requestedPageIdRef.current)
              ? requestedPageIdRef.current!
              : data.pages[0]?.pageId
        setActiveId(initialPageId)
        document.title = data.spaceTitle
      })
      .catch((error: Error) => {
        if (!alive) return
        if (error.message.includes('登录')) {
          setNeedLogin(true)
        } else {
          setInvalid(true)
        }
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [shareToken])

  /**
   * 当前选中文档写入地址栏，刷新后可继续定位。
   */
  useEffect(() => {
    if (loading || !meta) return
    const currentPageId = searchParams.get('pageId')
    if (currentPageId === activeId) return

    const nextSearchParams = new URLSearchParams(searchParams)
    if (activeId) {
      nextSearchParams.set('pageId', activeId)
    } else {
      nextSearchParams.delete('pageId')
    }
    setSearchParams(nextSearchParams, { replace: true })
  }, [activeId, loading, meta, searchParams, setSearchParams])

  /**
   * 加载页面正文
   */
  useEffect(() => {
    if (!shareToken || !activeId) return
    let alive = true
    infoDocSpaceSharePage(shareToken, activeId)
      .then((data) => {
        if (!alive) return
        setPage(data)
        scrollRef.current?.scrollTo({ top: 0 })
      })
      .catch(() => {
        if (alive) setPage(undefined)
      })
    return () => {
      alive = false
    }
  }, [shareToken, activeId])

  const treeData = useMemo(() => (meta?.scope === 'space' ? buildTree(meta.pages) : []), [meta])
  const keyword = search.trim().toLocaleLowerCase()
  const visibleTreeData = useMemo(() => (keyword ? filterTree(treeData, keyword) : treeData), [treeData, keyword])
  const visibleExpandedKeys = keyword
    ? getExpandableKeys(visibleTreeData)
    : (expandedKeys ?? getExpandableKeys(treeData))
  const breadcrumb = useMemo(() => {
    if (!page || meta?.scope !== 'space') return page ? [page.pageTitle] : []
    const chain: string[] = []
    let current: DocSpacePageNode | undefined = page
    while (current) {
      chain.unshift(current.pageTitle)
      current = meta.pages.find(({ pageId }) => pageId === current?.parentId)
    }
    return chain
  }, [meta, page])

  /**
   * 前往登录并回到当前分享页
   */
  const handleLogin = () => {
    window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`
  }

  if (loading) {
    return (
      <div className="docs-share docs-share-placeholder">
        <Skeleton active paragraph={{ rows: 10 }} />
      </div>
    )
  }

  if (needLogin) {
    return (
      <div className="docs-share docs-share-placeholder">
        <Result
          icon={<LockOutlined />}
          title="该分享需要登录后查看"
          subTitle="登录后会回到当前分享链接"
          extra={
            <Button type="primary" onClick={handleLogin}>
              去登录
            </Button>
          }
        />
      </div>
    )
  }

  if (invalid || !meta) {
    return (
      <div className="docs-share docs-share-placeholder">
        <Result status="404" title="分享链接无效或已关闭" />
      </div>
    )
  }

  const sidebarOverlay = screens.md === false
  const showOutline = !!page?.content && screens.lg !== false

  return (
    <div
      className={`docs-editor docs-share ${sidebarOpen ? 'is-sidebar-open' : ''}`}
      style={
        {
          '--docs-bg': token.colorBgContainer,
          '--docs-sidebar-bg': token.colorFillQuaternary,
          '--docs-border': token.colorBorderSecondary,
          '--docs-text': token.colorText,
          '--docs-text-secondary': token.colorTextSecondary,
          '--docs-primary': token.colorPrimaryText,
          '--docs-selected': token.colorPrimaryBg,
        } as React.CSSProperties
      }
    >
      <Splitter className="docs-editor-layout" onResize={([width]) => setSidebarWidth(width)}>
        {meta.scope === 'space' && (
          <Splitter.Panel
            className="docs-editor-navigation"
            size={sidebarOverlay ? 0 : sidebarWidth}
            min={184}
            max={360}
            resizable={!sidebarOverlay}
          >
            <aside className="docs-editor-aside" id="docs-editor-sidebar">
              <div className="docs-editor-space">
                <span className="docs-editor-space-title" title={meta.spaceTitle}>
                  {meta.spaceTitle}
                </span>
              </div>
              <div className="docs-editor-pages">
                <div className="docs-tree">
                  {meta.pages.length > 0 && (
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
                  <div className="docs-tree-header">文档目录</div>
                  {visibleTreeData.length > 0 ? (
                    <Tree
                      blockNode
                      expandedKeys={visibleExpandedKeys}
                      selectedKeys={activeId ? [activeId] : []}
                      treeData={visibleTreeData}
                      titleRender={(node) => (
                        <span className="docs-tree-title">
                          <FileTextOutlined />
                          <span className="docs-tree-title-text" title={String(node.title)}>
                            {node.title as React.ReactNode}
                          </span>
                        </span>
                      )}
                      onExpand={(keys) => setExpandedKeys(keys)}
                      onSelect={(keys) => {
                        if (!keys[0]) return
                        setSidebarOpen(false)
                        setPage(undefined)
                        setActiveId(String(keys[0]))
                      }}
                    />
                  ) : (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有匹配的文档" />
                  )}
                </div>
              </div>
            </aside>
          </Splitter.Panel>
        )}

        <Splitter.Panel className="docs-editor-workspace">
          <header className="docs-editor-header docs-share-header">
            <div className="docs-editor-location">
              {meta.scope === 'space' && (
                <Button
                  className="docs-editor-menu"
                  type="text"
                  icon={<MenuOutlined />}
                  aria-label="文档目录"
                  aria-controls="docs-editor-sidebar"
                  aria-expanded={sidebarOpen}
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                />
              )}
              <span className="docs-share-location">{[meta.spaceTitle, ...breadcrumb].join(' › ')}</span>
            </div>
            <Tag color="blue">只读分享</Tag>
          </header>

          <Splitter className="docs-editor-body" onResize={([width]) => setOutlineWidth(width)}>
            <Splitter.Panel
              size={showOutline ? (outlineOpen ? outlineWidth : 50) : 0}
              min={148}
              max={300}
              resizable={showOutline && outlineOpen}
            >
              {showOutline && (
                <aside className={`docs-editor-outline ${outlineOpen ? '' : 'is-collapsed'}`} aria-label="正文大纲">
                  <div className="docs-editor-outline-header">
                    {outlineOpen && <span>正文大纲</span>}
                    <Button
                      type="text"
                      size="small"
                      icon={outlineOpen ? <DoubleLeftOutlined /> : <DoubleRightOutlined />}
                      aria-label={outlineOpen ? '收起大纲' : '展开大纲'}
                      aria-expanded={outlineOpen}
                      onClick={() => setOutlineOpen(!outlineOpen)}
                    />
                  </div>
                  {outlineOpen && <DocOutline scrollRef={scrollRef} />}
                </aside>
              )}
            </Splitter.Panel>
            <Splitter.Panel>
              <main className="docs-editor-main" ref={scrollRef}>
                {page ? (
                  <article className="docs-article">
                    <h1 className="docs-article-title">{page.pageTitle}</h1>
                    <div className="docs-article-meta">
                      {page.updateByName && <span>{page.updateByName}</span>}
                      <span>更新于 {page.updateTime || '-'}</span>
                    </div>
                    {page.content ? (
                      <MarkdownViewer content={page.content} />
                    ) : (
                      <Empty description="这篇文档还没有内容" />
                    )}
                  </article>
                ) : (
                  <Empty description="暂无可阅读的内容" style={{ marginTop: 96 }} />
                )}
              </main>
            </Splitter.Panel>
          </Splitter>
        </Splitter.Panel>
      </Splitter>

      {sidebarOpen && (
        <button
          type="button"
          className="docs-editor-backdrop"
          aria-label="关闭文档目录"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  )
}

export default DocSpaceShare
