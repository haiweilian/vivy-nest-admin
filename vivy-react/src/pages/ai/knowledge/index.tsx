import { FileSearchOutlined, UploadOutlined } from '@ant-design/icons'
import { ProTable } from '@ant-design/pro-components'
import type { ActionType, ProColumns } from '@ant-design/pro-components'
import { Access, useAccess } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Button, Popconfirm, Tag, Upload } from 'antd'
import { useRef, useState } from 'react'
import {
  addKnowledgeDocument,
  deleteKnowledgeDocument,
  listKnowledgeDocument,
  reindexKnowledgeDocument,
} from '@/apis/ai/knowledge'
import type { KnowledgeDocumentModel, KnowledgeSearchResult } from '@/apis/ai/knowledge'
import { Message } from '@/components/App'
import DocumentChunks from './components/DocumentChunks'
import DocumentPreview from './components/DocumentPreview'
import DocumentSearch from './components/DocumentSearch'

const documentExtension = '.md'

function polling(rows: KnowledgeDocumentModel[]) {
  return rows.some((row) => row.status === 'pending') ? 5000 : 0
}

const statuses = {
  pending: { color: 'processing', label: '待索引' },
  ready: { color: 'success', label: '可检索' },
  failed: { color: 'error', label: '索引失败' },
}

export default function Knowledge() {
  const { hasPermission } = useAccess()
  const canQuery = hasPermission('ai:knowledge:query')
  const canUpdate = hasPermission('ai:knowledge:update')
  const canDelete = hasPermission('ai:knowledge:delete')

  const actionRef = useRef<ActionType>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [documentView, setDocumentView] = useState<
    | { type: 'preview'; document: KnowledgeDocumentModel | KnowledgeSearchResult }
    | { type: 'chunks'; document: KnowledgeDocumentModel }
  >()

  function closeDocument() {
    setDocumentView(undefined)
  }

  const { run: upload, loading: uploading } = useRequest(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith(documentExtension)) {
        Message.error(`请选择 ${documentExtension} 格式的文档`)
        return
      }
      if (file.size > 2_000_000) {
        Message.error('文档大小不能超过 2 MB')
        return
      }
      const content = await file.text()
      if (!content.trim() || content.length > 500_000) {
        Message.error('正文须包含内容且不超过 50 万字符')
        return
      }
      await addKnowledgeDocument({
        title: file.name.slice(0, -documentExtension.length).slice(0, 200),
        content,
      })
      Message.success('文档已上传')
      actionRef.current?.reload(true)
    },
    { manual: true }
  )

  const columns: ProColumns<KnowledgeDocumentModel>[] = [
    {
      title: '文档标题',
      dataIndex: 'title',
      ellipsis: true,
      fieldProps: { placeholder: '请输入文档标题', maxLength: 200 },
    },
    {
      title: '索引状态',
      dataIndex: 'status',
      search: false,
      width: 120,
      render: (_, item) => {
        const status = statuses[item.status]
        return <Tag color={status.color}>{status.label}</Tag>
      },
    },
    { title: '上传时间', dataIndex: 'createTime', search: false, width: 170 },
    {
      title: '操作',
      valueType: 'option',
      key: 'option',
      width: 360,
      hideInTable: !canQuery && !canUpdate && !canDelete,
      render: (_, item) => [
        <Access key="preview" accessible={canQuery}>
          <Button type="link" onClick={() => setDocumentView({ type: 'preview', document: item })}>
            查看文档
          </Button>
        </Access>,
        <Access key="chunks" accessible={canQuery}>
          <Button type="link" onClick={() => setDocumentView({ type: 'chunks', document: item })}>
            查看分片
          </Button>
        </Access>,
        <Access key="reindex" accessible={canUpdate}>
          <Button
            type="link"
            disabled={item.status === 'pending'}
            onClick={async () => {
              await reindexKnowledgeDocument(item.id)
              Message.success('已提交索引任务')
              actionRef.current?.reload()
            }}
          >
            {item.status === 'failed' ? '重试' : '重建索引'}
          </Button>
        </Access>,
        <Access key="delete" accessible={canDelete}>
          <Popconfirm
            title="确认删除此文档？"
            onConfirm={async () => {
              await deleteKnowledgeDocument(item.id)
              Message.success('文档已删除')
              actionRef.current?.reload()
            }}
          >
            <Button type="link" danger>
              删除
            </Button>
          </Popconfirm>
        </Access>,
      ],
    },
  ]

  return (
    <Access accessible={hasPermission('ai:knowledge:list')}>
      <ProTable<KnowledgeDocumentModel>
        rowKey="id"
        headerTitle="知识文档"
        actionRef={actionRef}
        bordered
        scroll={{ x: 900 }}
        polling={polling}
        columns={columns}
        request={async ({ current, pageSize, title }) => {
          const { items, meta } = await listKnowledgeDocument({
            search: title?.trim() || undefined,
            page: current,
            limit: pageSize,
          })
          return { data: items, total: meta.totalItems }
        }}
        toolbar={{
          actions: [
            <Access key="search" accessible={hasPermission('ai:knowledge:use')}>
              <Button icon={<FileSearchOutlined />} onClick={() => setSearchOpen(true)}>
                知识检索
              </Button>
            </Access>,
            <Access key="upload" accessible={hasPermission('ai:knowledge:add')}>
              <Upload
                accept={documentExtension}
                showUploadList={false}
                beforeUpload={(file) => {
                  upload(file)
                  return Upload.LIST_IGNORE
                }}
              >
                <Button type="primary" icon={<UploadOutlined />} loading={uploading} disabled={uploading}>
                  上传文档
                </Button>
              </Upload>
            </Access>,
          ],
        }}
      />

      {searchOpen && hasPermission('ai:knowledge:use') && (
        <DocumentSearch
          onClose={() => setSearchOpen(false)}
          onPreview={canQuery ? (document) => setDocumentView({ type: 'preview', document }) : undefined}
        />
      )}

      {canQuery && documentView?.type === 'preview' && (
        <DocumentPreview key={documentView.document.id} document={documentView.document} onClose={closeDocument} />
      )}

      {canQuery && documentView?.type === 'chunks' && (
        <DocumentChunks key={documentView.document.id} document={documentView.document} onClose={closeDocument} />
      )}
    </Access>
  )
}
