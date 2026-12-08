import { CopyOutlined, LinkOutlined, PlusOutlined, ShareAltOutlined } from '@ant-design/icons'
import { useRequest } from '@umijs/max'
import { App, Button, Empty, Input, Modal, Popconfirm, Radio, Spin, Tag, Typography } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { addDocSpaceShare, closeDocSpaceShare, listDocSpaceShares, openDocSpaceShare } from '@/apis/docs/space'
import type { DocSpaceModel, DocSpaceShareAccessType, DocSpaceShareModel } from '@/apis/docs/space'
import './ShareModal.scss'

interface ShareModalProps {
  space?: DocSpaceModel
  pageId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

const ShareModal: React.FC<ShareModalProps> = ({ space, pageId, open, onOpenChange }) => {
  const { message } = App.useApp()
  const [accessType, setAccessType] = useState<DocSpaceShareAccessType>('public')
  const [shares, setShares] = useState<DocSpaceShareModel[]>([])
  const [creating, setCreating] = useState(false)

  const { run: runList, loading } = useRequest(listDocSpaceShares, {
    manual: true,
    onSuccess(data) {
      setShares(data)
    },
  })

  const { run: runClose } = useRequest(closeDocSpaceShare, {
    manual: true,
    onSuccess() {
      message.success('分享已关闭')
      space && runList(space.spaceId)
    },
  })

  const {
    run: runOpen,
    loading: opening,
    params: openParams,
  } = useRequest(openDocSpaceShare, {
    manual: true,
    onSuccess() {
      message.success('分享已重新开启')
      space && runList(space.spaceId)
    },
  })

  useEffect(() => {
    if (!open || !space) return
    runList(space.spaceId)
  }, [open, space, runList])

  /**
   * 当前弹窗范围内的分享链接
   */
  const visibleShares = useMemo(
    () => shares.filter((share) => (share.pageId || undefined) === (pageId || undefined)),
    [shares, pageId]
  )

  /**
   * 生成分享链接
   */
  const handleCreate = async () => {
    if (!space) return
    setCreating(true)
    try {
      await addDocSpaceShare(space.spaceId, { pageId, accessType })
      message.success('分享链接已生成')
      runList(space.spaceId)
    } finally {
      setCreating(false)
    }
  }

  /**
   * 复制分享链接
   * @param shareToken 分享标识
   */
  const handleCopy = async (shareToken: string) => {
    await navigator.clipboard.writeText(`${window.location.origin}/docs/share/${shareToken}`)
    message.success('链接已复制')
  }

  return (
    <Modal
      open={open}
      title="分享"
      width={520}
      footer={null}
      onCancel={() => onOpenChange(false)}
      afterOpenChange={(visible) => !visible && setShares([])}
    >
      <div className="docs-share">
        <div className="docs-share-target">
          <ShareAltOutlined className="docs-share-target-icon" />
          <span className="docs-share-target-label">分享范围</span>
          <Typography.Text strong ellipsis className="docs-share-target-name">
            {pageId ? '当前文档' : `整个空间「${space?.spaceTitle ?? ''}」`}
          </Typography.Text>
        </div>

        <div className="docs-share-create">
          <Radio.Group
            value={accessType}
            optionType="button"
            buttonStyle="solid"
            onChange={(e) => setAccessType(e.target.value)}
          >
            <Radio.Button value="public">公开访问</Radio.Button>
            <Radio.Button value="login">需要登录</Radio.Button>
          </Radio.Group>
          <Button type="primary" icon={<PlusOutlined />} loading={creating} onClick={handleCreate}>
            生成链接
          </Button>
        </div>
        <div className="docs-share-hint">
          {accessType === 'public' ? '拿到链接的人都可以只读查看，无需登录。' : '只有登录后的用户才能只读查看。'}
        </div>

        <div className="docs-share-list">
          <div className="docs-share-list-head">
            <span>已生成的链接</span>
            <span className="docs-share-list-count">{visibleShares.length}</span>
          </div>

          {loading ? (
            <div className="docs-share-loading">
              <Spin />
            </div>
          ) : visibleShares.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有分享链接" />
          ) : (
            visibleShares.map((share) => {
              const shareUrl = `${window.location.origin}/docs/share/${share.shareToken}`
              const closed = share.status !== '0'
              return (
                <div key={share.shareId} className={`docs-share-item${closed ? ' is-closed' : ''}`}>
                  <div className="docs-share-item-head">
                    <Tag color={share.accessType === 'public' ? 'green' : 'blue'}>
                      {share.accessType === 'public' ? '公开' : '登录'}
                    </Tag>
                    <span className="docs-share-item-time">{share.createTime?.slice(0, 16) ?? '-'}</span>
                    {closed ? (
                      <>
                        <Tag className="docs-share-item-status">已关闭</Tag>
                        <Button
                          type="link"
                          size="small"
                          loading={opening && openParams?.[0] === share.shareId}
                          onClick={() => runOpen(share.shareId)}
                        >
                          重新开启
                        </Button>
                      </>
                    ) : (
                      <Popconfirm title="关闭后该链接立即失效，是否继续？" onConfirm={() => runClose(share.shareId)}>
                        <Button type="link" size="small" danger>
                          关闭
                        </Button>
                      </Popconfirm>
                    )}
                  </div>
                  <div className="docs-share-item-link">
                    <Input readOnly value={shareUrl} prefix={<LinkOutlined />} />
                    <Button icon={<CopyOutlined />} disabled={closed} onClick={() => handleCopy(share.shareToken)}>
                      复制
                    </Button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </Modal>
  )
}

export default ShareModal
