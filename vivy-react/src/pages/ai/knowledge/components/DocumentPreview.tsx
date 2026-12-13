import { useRequest } from 'ahooks'
import { Alert, Modal, Spin } from 'antd'
import { infoKnowledgeDocument } from '@/apis/ai/knowledge'
import type { KnowledgeDocumentModel, KnowledgeSearchResult } from '@/apis/ai/knowledge'
import MarkdownViewer from '@/components/MarkdownEditor/MarkdownViewer'

export default function DocumentPreview({
  document,
  onClose,
}: {
  document: KnowledgeDocumentModel | KnowledgeSearchResult
  onClose: () => void
}) {
  const id = 'documentId' in document ? document.documentId : document.id
  const { data, loading, error } = useRequest(() => infoKnowledgeDocument(id))
  return (
    <Modal open title={data?.title || document.title} width={860} footer={null} onCancel={onClose}>
      {loading ? <Spin /> : null}
      {error ? <Alert type="error" title="无法读取文档" /> : null}
      {data ? <MarkdownViewer content={data.content} /> : null}
    </Modal>
  )
}
