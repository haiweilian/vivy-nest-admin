import { useRequest } from 'ahooks'
import { Button, Empty, Input, List, Modal } from 'antd'
import { searchKnowledge } from '@/apis/ai/knowledge'
import type { KnowledgeSearchResult } from '@/apis/ai/knowledge'

export default function DocumentSearch({
  onClose,
  onPreview,
}: {
  onClose: () => void
  onPreview?: (match: KnowledgeSearchResult) => void
}) {
  const {
    data: matches,
    loading: searching,
    run: search,
    cancel,
    mutate,
  } = useRequest(searchKnowledge, { manual: true })
  return (
    <Modal open title="知识检索" width={720} footer={null} onCancel={onClose}>
      <Input.Search
        aria-label="检索知识文档"
        placeholder="检索全部文档正文"
        loading={searching}
        maxLength={480}
        allowClear
        onChange={(event) => {
          if (!event.target.value) {
            cancel()
            mutate(undefined)
          }
        }}
        onSearch={(value) => {
          if (value.trim()) search(value.trim())
        }}
      />
      {matches && (
        <List
          rowKey="id"
          dataSource={matches}
          locale={{ emptyText: <Empty description="没有找到相关片段" /> }}
          renderItem={(match) => (
            <List.Item>
              <List.Item.Meta
                title={
                  onPreview ? (
                    <Button type="link" onClick={() => onPreview(match)}>
                      {match.title}
                    </Button>
                  ) : (
                    match.title
                  )
                }
                description={
                  <>
                    {match.heading && <strong>{match.heading}</strong>}
                    <p>{match.content}</p>
                  </>
                }
              />
            </List.Item>
          )}
        />
      )}
    </Modal>
  )
}
