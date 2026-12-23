import { type DrawerFormProps, type ProFormInstance, DrawerForm, ProFormUploadButton } from '@ant-design/pro-components'
import { useRequest } from '@umijs/max'
import { UploadFile } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { fileUseOptions, uploadFiles } from '@/apis/file'
import UseSelect from './UseSelect'

const UploadsForm: React.FC<DrawerFormProps> = ({ open, ...props }) => {
  const formRef = useRef<ProFormInstance>(undefined)

  useEffect(() => {
    if (open) formRef.current?.resetFields()
  }, [open])

  /**
   * 获取用途选项
   */
  const [useOptions, setUseOptions] = useState<string[]>([])
  useRequest(fileUseOptions, {
    onSuccess(data) {
      setUseOptions(data)
    },
  })

  /**
   * 提交表单
   * @param values 表单值
   */
  const handleSubmit = async (values: { fileUse?: string; files: UploadFile[] }) => {
    const data = new FormData()
    data.append('path', 'base')
    if (values.fileUse) data.append('fileUse', values.fileUse)
    for (const file of values.files) {
      data.append('files', file.originFileObj!)
    }
    await uploadFiles(data)
  }

  return (
    <DrawerForm
      {...props}
      open={open}
      layout="horizontal"
      labelCol={{ flex: '100px' }}
      formRef={formRef}
      title={`新增文件`}
      onFinish={async (values: any) => {
        await handleSubmit(values)
        props.onFinish?.(values)
        return true
      }}
    >
      <UseSelect options={useOptions} onChange={setUseOptions} />
      <ProFormUploadButton
        name="files"
        label="上传文件"
        max={1}
        required
        rules={[{ required: true, message: '请上传文件' }]}
        fieldProps={{ multiple: true, maxCount: 99 }}
      />
    </DrawerForm>
  )
}

export default UploadsForm
