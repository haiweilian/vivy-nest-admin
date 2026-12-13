import { ProTable } from '@ant-design/pro-components'
import { Drawer } from 'antd'
import { listKnowledgeChunk } from '@/apis/ai/knowledge'
import type { KnowledgeChunkModel, KnowledgeDocumentModel } from '@/apis/ai/knowledge'

export default function DocumentChunks({
  document,
  onClose,
}: {
  document: KnowledgeDocumentModel
  onClose: () => void
}) {
  return (
    <Drawer open size="large" title={`${document.title} · 文档分片`} onClose={onClose}>
      <ProTable<KnowledgeChunkModel>
        rowKey="id"
        bordered
        cardProps={{ styles: { body: { padding: 0 } } }}
        scroll={{ x: 560 }}
        search={false}
        options={false}
        columns={[
          { title: '序号', dataIndex: 'ordinal', width: 64, render: (_, item) => item.ordinal + 1 },
          { title: '标题路径', dataIndex: 'heading', width: 180 },
          {
            title: '分片内容',
            dataIndex: 'content',
            render: (_, item) => <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.content}</div>,
          },
        ]}
        request={async ({ current, pageSize }) => {
          const { items, meta } = await listKnowledgeChunk(document.id, { page: current, limit: pageSize })
          return { data: items, total: meta.totalItems }
        }}
      />
    </Drawer>
  )
}
