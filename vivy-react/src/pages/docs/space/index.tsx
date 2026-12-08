import { DeleteOutlined, EditOutlined, PlusOutlined, ShareAltOutlined } from '@ant-design/icons'
import type { ActionType, ProColumns } from '@ant-design/pro-components'
import { ProTable } from '@ant-design/pro-components'
import { Access, useAccess, useModel } from '@umijs/max'
import { Button, Popconfirm } from 'antd'
import { useRef, useState } from 'react'
import { deleteDocSpace, listDocSpace } from '@/apis/docs/space'
import type { DocSpaceModel } from '@/apis/docs/space'
import { DictTag } from '@/components/Dict'
import ShareModal from './components/ShareModal'
import UpdateForm from './components/UpdateForm'

const DocSpace = () => {
  const { hasPermission } = useAccess()
  const actionRef = useRef<ActionType>(null)
  const [record, setRecord] = useState<DocSpaceModel>()
  const [updateOpen, setUpdateOpen] = useState(false)
  const [shareSpace, setShareSpace] = useState<DocSpaceModel>()
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])

  /**
   * 注册字典数据
   */
  const { loadDict } = useModel('dict')
  const sysNormalDisable = loadDict('sys_normal_disable')

  /**
   * 删除文档空间
   * @param spaceIds 空间ID
   */
  const handleDelete = async (spaceIds: string | string[]) => {
    await deleteDocSpace(spaceIds)
    setSelectedRowKeys([])
    actionRef.current?.reload()
  }

  /**
   * 打开文档空间编辑窗口
   * @param spaceId 空间ID
   */
  const handleEdit = (spaceId: string) => {
    window.open(`/docs/editor/${spaceId}`, '_blank')
  }

  /**
   * 表格列配置
   */
  const columns: ProColumns<DocSpaceModel>[] = [
    {
      title: '空间标题',
      dataIndex: 'spaceTitle',
    },
    {
      title: '简介',
      dataIndex: 'spaceDesc',
      search: false,
      ellipsis: true,
    },
    {
      title: '文档数',
      dataIndex: 'pageCount',
      search: false,
      width: 90,
    },
    {
      title: '状态',
      dataIndex: 'status',
      search: false,
      width: 90,
      render: (_, record) => {
        return <DictTag options={sysNormalDisable} value={record.status} />
      },
    },
    {
      title: '维护人',
      dataIndex: 'updateByName',
      search: false,
      width: 120,
    },
    {
      title: '更新时间',
      dataIndex: 'updateTime',
      search: false,
      valueType: 'dateTime',
      width: 180,
    },
    {
      title: '操作',
      valueType: 'option',
      key: 'option',
      width: 220,
      render: (_, record) => [
        <Access key="edit" accessible={hasPermission('doc:space:update')}>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record.spaceId)}>
            编辑
          </Button>
        </Access>,
        <Access key="share" accessible={hasPermission('doc:space:share')}>
          <Button type="link" icon={<ShareAltOutlined />} onClick={() => setShareSpace(record)}>
            分享
          </Button>
        </Access>,
        <Access key="update" accessible={hasPermission('doc:space:update')}>
          <Button
            type="link"
            onClick={() => {
              setRecord(record)
              setUpdateOpen(true)
            }}
          >
            修改
          </Button>
        </Access>,
        <Access key="delete" accessible={hasPermission('doc:space:delete')}>
          <Popconfirm title="删除后空间和文档将一并移除，是否确认？" onConfirm={() => handleDelete(record.spaceId)}>
            <Button type="link" danger>
              删除
            </Button>
          </Popconfirm>
        </Access>,
      ],
    },
  ]

  return (
    <>
      <ProTable
        rowKey="spaceId"
        headerTitle="文档空间列表"
        bordered
        columns={columns}
        actionRef={actionRef}
        rowSelection={{
          selectedRowKeys,
          onChange: setSelectedRowKeys,
        }}
        request={async (params) => {
          const { items, meta } = await listDocSpace({
            ...params,
            page: params.current,
            limit: params.pageSize,
          })
          return {
            data: items,
            total: meta.totalItems,
          }
        }}
        toolbar={{
          actions: [
            <Access key="add" accessible={hasPermission('doc:space:add')}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => {
                  setRecord(undefined)
                  setUpdateOpen(true)
                }}
              >
                新增空间
              </Button>
            </Access>,
            <Access key="delete" accessible={hasPermission('doc:space:delete')}>
              <Popconfirm
                title="删除后空间和文档将一并移除，是否确认？"
                disabled={!selectedRowKeys.length}
                onConfirm={() => handleDelete(selectedRowKeys as string[])}
              >
                <Button icon={<DeleteOutlined />} type="primary" danger disabled={!selectedRowKeys.length}>
                  删除
                </Button>
              </Popconfirm>
            </Access>,
          ],
        }}
      />

      <UpdateForm
        record={record}
        open={updateOpen}
        onOpenChange={setUpdateOpen}
        onFinish={async () => actionRef.current?.reload()}
      />

      <ShareModal space={shareSpace} open={!!shareSpace} onOpenChange={(open) => !open && setShareSpace(undefined)} />
    </>
  )
}

export default DocSpace
