import {
  type DrawerFormProps,
  type ProFormInstance,
  DrawerForm,
  ProFormRadio,
  ProFormText,
  ProFormTextArea,
} from '@ant-design/pro-components'
import { useModel } from '@umijs/max'
import { useCallback, useEffect, useRef } from 'react'
import { addDocSpace, updateDocSpace } from '@/apis/docs/space'
import type { CreateDocSpaceParams, DocSpaceModel } from '@/apis/docs/space'

interface UpdateFormProps extends DrawerFormProps {
  record?: DocSpaceModel
}

const UpdateForm: React.FC<UpdateFormProps> = ({ record, open, ...props }) => {
  const formRef = useRef<ProFormInstance>(undefined)

  /**
   * 注册字典数据
   */
  const { loadDict, toSelect } = useModel('dict')
  const sysNormalDisable = loadDict('sys_normal_disable')

  /**
   * 初始化表单
   */
  const handleInitial = useCallback(() => {
    formRef.current?.resetFields()
    if (record) {
      formRef.current?.setFieldsValue(record)
    } else {
      formRef.current?.setFieldsValue({ status: '0' })
    }
  }, [record])

  useEffect(() => {
    if (!open) return
    handleInitial()
  }, [open, handleInitial])

  /**
   * 提交表单
   * @param values 表单值
   */
  const handleSubmit = async (values: CreateDocSpaceParams) => {
    if (record) {
      await updateDocSpace(record.spaceId, values)
    } else {
      await addDocSpace(values)
    }
  }

  return (
    <DrawerForm
      {...props}
      open={open}
      size={560}
      layout="horizontal"
      labelCol={{ flex: '80px' }}
      formRef={formRef}
      title={record ? '编辑空间' : '新增空间'}
      onFinish={async (values: any) => {
        await handleSubmit(values)
        props.onFinish?.(values)
        return true
      }}
    >
      <ProFormText name="spaceTitle" label="空间标题" rules={[{ required: true }]} fieldProps={{ maxLength: 100 }} />
      <ProFormTextArea
        name="spaceDesc"
        label="空间简介"
        fieldProps={{ maxLength: 500, rows: 3, showCount: true }}
        placeholder="简单描述这个空间的用途"
      />
      <ProFormRadio.Group
        name="status"
        label="空间状态"
        rules={[{ required: true }]}
        fieldProps={{ options: toSelect(sysNormalDisable) }}
      />
    </DrawerForm>
  )
}

export default UpdateForm
