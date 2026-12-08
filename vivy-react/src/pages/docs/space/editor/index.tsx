import { DoubleLeftOutlined, DoubleRightOutlined, MenuOutlined, ShareAltOutlined } from '@ant-design/icons'
import { useParams, useSearchParams } from '@umijs/max'
import { Breadcrumb, Button, Dropdown, Grid, Input, Result, Skeleton, Space, Splitter, Tag, theme } from 'antd'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { infoDocSpace, infoDocSpacePage, listDocSpacePages, updateDocSpacePage } from '@/apis/docs/space'
import type { DocSpaceModel, DocSpacePageDetail, DocSpacePageNode } from '@/apis/docs/space'
import { MarkdownEditor } from '@/components/MarkdownEditor'
import { formatDateTime } from '@/utils/date'
import ShareModal from '../components/ShareModal'
import DocOutline from './components/DocOutline'
import PageTree from './components/PageTree'
import './index.scss'

const DocSpaceEditor = () => {
  const { spaceId } = useParams<{ spaceId: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedPageIdRef = useRef(searchParams.get('pageId'))
  const { token } = theme.useToken()
  const screens = Grid.useBreakpoint()
  const scrollRef = useRef<HTMLElement>(null)
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())
  const latestDraftRef = useRef<{ pageId: string; pageTitle: string; content: string } | undefined>(undefined)
  const savedDraftRef = useRef<{ pageId: string; pageTitle: string; content: string } | undefined>(undefined)

  const [space, setSpace] = useState<DocSpaceModel>()
  const [pages, setPages] = useState<DocSpacePageNode[]>([])
  const [activeId, setActiveId] = useState<string>()
  const [page, setPage] = useState<DocSpacePageDetail>()
  const [loading, setLoading] = useState(true)
  const [pageTitle, setPageTitle] = useState('')
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useState(248)
  const [outlineWidth, setOutlineWidth] = useState(200)
  const [outlineOpen, setOutlineOpen] = useState(true)
  const [toolbarContainer, setToolbarContainer] = useState<HTMLDivElement | null>(null)
  const [shareTarget, setShareTarget] = useState<{ open: boolean; pageId?: string }>({ open: false })

  /**
   * 按顺序保存最新的页面标题和正文
   * @param pageId 页面ID
   */
  const queueSave = useCallback((pageId: string) => {
    saveQueueRef.current = saveQueueRef.current.then(async () => {
      const current = latestDraftRef.current
      if (!current || current.pageId !== pageId) return
      const saved = savedDraftRef.current
      if (
        saved?.pageId === current.pageId &&
        saved.pageTitle === current.pageTitle &&
        saved.content === current.content
      )
        return
      if (!current.pageTitle.trim()) {
        setSaveError(true)
        return
      }

      setSaving(true)
      try {
        await updateDocSpacePage(current.pageId, { pageTitle: current.pageTitle, content: current.content })
        savedDraftRef.current = current
        setPage((prev) => (prev?.pageId === current.pageId ? { ...prev, ...current } : prev))
        setPages((prev) =>
          prev.map((item) => (item.pageId === current.pageId ? { ...item, pageTitle: current.pageTitle } : item))
        )
        setSaveError(false)
      } catch {
        // 请求层已提示错误，保留本地内容，后续输入会再次触发保存。
        setSaveError(true)
      } finally {
        setSaving(false)
      }
    })
    return saveQueueRef.current
  }, [])

  /**
   * 页面树变更后同步树、正文和选中状态
   * @param selectId 需要选中的页面
   */
  const handlePageChanged = useCallback(
    async (selectId?: string) => {
      if (!spaceId) return
      const data = await listDocSpacePages(spaceId)
      setPages(data)

      if (selectId) {
        if (selectId === activeId) {
          // 当前页标题或正文变化，重新读回
          const detail = await infoDocSpacePage(selectId)
          setPage(detail)
          setPageTitle(detail.pageTitle)
          setDraft(detail.content ?? '')
          latestDraftRef.current = { pageId: detail.pageId, pageTitle: detail.pageTitle, content: detail.content ?? '' }
          savedDraftRef.current = latestDraftRef.current
        } else {
          setActiveId(selectId)
        }
        return
      }

      // 当前页被删除时回到第一页
      if (activeId && !data.some((item) => item.pageId === activeId)) {
        setPage(undefined)
        setActiveId(data[0]?.pageId)
      }
    },
    [spaceId, activeId]
  )

  /**
   * 加载文档空间与页面树
   */
  useEffect(() => {
    if (!spaceId) return
    let alive = true
    Promise.all([infoDocSpace(spaceId), listDocSpacePages(spaceId)])
      .then(([spaceData, pageData]) => {
        if (!alive) return
        setSpace(spaceData)
        setPages(pageData)
        const initialPageId = pageData.some(({ pageId }) => pageId === requestedPageIdRef.current)
          ? requestedPageIdRef.current!
          : pageData[0]?.pageId
        setActiveId(initialPageId)
        document.title = spaceData.spaceTitle
      })
      .catch(() => {
        if (alive) setSpace(undefined)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [spaceId])

  /**
   * 加载页面正文
   */
  useEffect(() => {
    if (!activeId) return
    let alive = true
    infoDocSpacePage(activeId).then((data) => {
      if (!alive) return
      setPage(data)
      setPageTitle(data.pageTitle)
      setDraft(data.content ?? '')
      latestDraftRef.current = { pageId: data.pageId, pageTitle: data.pageTitle, content: data.content ?? '' }
      savedDraftRef.current = latestDraftRef.current
      scrollRef.current?.scrollTo({ top: 0 })
    })
    return () => {
      alive = false
    }
  }, [activeId])

  /**
   * 切换页面
   * @param pageId 页面ID
   */
  const handleSelectPage = (pageId: string) => {
    if (saving) return
    setSidebarOpen(false)
    if (pageId === activeId) return
    setPage(undefined)
    setActiveId(pageId)
  }

  /**
   * 当前选中文档写入地址栏，刷新后可继续定位。
   */
  useEffect(() => {
    if (loading) return
    const currentPageId = searchParams.get('pageId')
    if (currentPageId === activeId) return

    const nextSearchParams = new URLSearchParams(searchParams)
    if (activeId) {
      nextSearchParams.set('pageId', activeId)
    } else {
      nextSearchParams.delete('pageId')
    }
    setSearchParams(nextSearchParams, { replace: true })
  }, [activeId, loading, searchParams, setSearchParams])

  const currentPageId = page?.pageId

  /**
   * 延迟保存正文和标题
   */
  useEffect(() => {
    if (!currentPageId) return
    latestDraftRef.current = { pageId: currentPageId, pageTitle, content: draft }
    const timer = window.setTimeout(() => {
      void queueSave(currentPageId)
    }, 700)

    return () => window.clearTimeout(timer)
  }, [currentPageId, pageTitle, draft, queueSave])

  /** 页面切换或离开编辑页时提交尚未触发的自动保存。 */
  useEffect(
    () => () => {
      if (activeId) void queueSave(activeId)
    },
    [activeId, queueSave]
  )

  /**
   * 当前页面的父级链
   */
  const breadcrumb = useMemo(() => {
    if (!page) return [] as DocSpacePageNode[]
    const chain: DocSpacePageNode[] = []
    let current: DocSpacePageNode | undefined = page
    while (current) {
      chain.unshift(current)
      const parentId: string = current.parentId
      current = pages.find((item) => item.pageId === parentId)
    }
    return chain
  }, [page, pages])

  /**
   * 返回文档空间列表
   */
  const handleBack = () => {
    if (window.opener) {
      window.close()
      return
    }
    window.location.assign('/docs/space')
  }

  if (loading) {
    return (
      <div className="docs-editor docs-editor-loading">
        <Skeleton active paragraph={{ rows: 12 }} />
      </div>
    )
  }

  if (!space) {
    return (
      <Result status="404" title="文档空间不存在或已被删除" extra={<Button onClick={handleBack}>返回列表</Button>} />
    )
  }

  const sidebarOverlay = screens.md === false
  const showOutline = !!page && screens.lg !== false

  return (
    <div
      className={`docs-editor ${sidebarOpen ? 'is-sidebar-open' : ''}`}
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
        <Splitter.Panel
          className="docs-editor-navigation"
          size={sidebarOverlay ? 0 : sidebarWidth}
          min={184}
          max={360}
          resizable={!sidebarOverlay}
        >
          <aside className="docs-editor-aside" id="docs-editor-sidebar">
            <div className="docs-editor-space">
              <span className="docs-editor-space-title" title={space.spaceTitle}>
                {space.spaceTitle}
              </span>
            </div>
            <div className="docs-editor-pages" inert={saving}>
              <PageTree
                spaceId={space.spaceId}
                pages={pages}
                activeId={activeId}
                onSelect={handleSelectPage}
                onReload={handlePageChanged}
              />
            </div>
          </aside>
        </Splitter.Panel>
        <Splitter.Panel className="docs-editor-workspace">
          <header className="docs-editor-header">
            <div className="docs-editor-location">
              <Button
                className="docs-editor-menu"
                type="text"
                icon={<MenuOutlined />}
                aria-label="文档目录"
                aria-controls="docs-editor-sidebar"
                aria-expanded={sidebarOpen}
                onClick={() => setSidebarOpen(!sidebarOpen)}
              />
              <Breadcrumb
                className="docs-breadcrumb"
                separator="›"
                items={[
                  { title: space.spaceTitle },
                  ...breadcrumb.map(({ pageId, pageTitle }) => ({
                    title:
                      pageId === activeId ? (
                        pageTitle
                      ) : (
                        <button type="button" onClick={() => handleSelectPage(pageId)}>
                          {pageTitle}
                        </button>
                      ),
                  })),
                ]}
              />
              {space.status !== '0' && <Tag>已关闭</Tag>}
            </div>
            <Space className="docs-editor-actions" size={8}>
              <Dropdown
                trigger={['click']}
                menu={{
                  items: [
                    { key: 'space', label: '分享整个空间' },
                    { key: 'page', label: '分享当前文档', disabled: !activeId },
                  ],
                  onClick: ({ key }) => setShareTarget({ open: true, pageId: key === 'page' ? activeId : undefined }),
                }}
              >
                <Button type="primary" icon={<ShareAltOutlined />} aria-label="分享">
                  分享
                </Button>
              </Dropdown>
            </Space>
            <div className="docs-editor-tools" ref={setToolbarContainer} />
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
                    <Input
                      className="docs-article-title"
                      variant="borderless"
                      aria-label="文档标题"
                      placeholder="无标题文档"
                      maxLength={200}
                      value={pageTitle}
                      onChange={(event) => {
                        const value = event.target.value
                        setPageTitle(value)
                        latestDraftRef.current = { pageId: page.pageId, pageTitle: value, content: draft }
                      }}
                    />
                    <div className="docs-article-meta">
                      {page.updateByName && <span>{page.updateByName}</span>}
                      <span>更新于 {formatDateTime(page.updateTime || space.updateTime) || '-'}</span>
                      <span role="status">
                        {saveError ? '保存失败，编辑内容已保留' : saving ? '正在保存…' : '已自动保存'}
                      </span>
                    </div>
                    <MarkdownEditor
                      key={page.pageId}
                      variant="document"
                      label="正文"
                      readOnly={false}
                      value={draft}
                      onChange={(value) => {
                        setDraft(value)
                        latestDraftRef.current = { pageId: page.pageId, pageTitle, content: value }
                      }}
                      toolbarContainer={toolbarContainer}
                    />
                  </article>
                ) : activeId ? (
                  <div className="docs-article">
                    <Skeleton active paragraph={{ rows: 6 }} />
                  </div>
                ) : (
                  <Result status="info" title="还没有文档" subTitle="从文档目录新建第一篇文档。" />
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

      <ShareModal
        space={space}
        pageId={shareTarget.pageId}
        open={shareTarget.open}
        onOpenChange={(open) => setShareTarget((prev) => ({ ...prev, open }))}
      />
    </div>
  )
}

export default DocSpaceEditor
