import type { Readable } from 'node:stream'
import type { FactoryProvider, ModuleMetadata } from '@nestjs/common'
import type { MediaDimensions } from './media-dimensions.js'

export interface StorageOptions {
  adapter: StorageAdapter
}

export interface StorageAsyncOptions {
  imports?: ModuleMetadata['imports']
  useFactory: (...args: any[]) => Promise<StorageOptions> | StorageOptions
  inject?: FactoryProvider['inject']
}

/** 调用方提供的文件内容与基本信息。 */
export interface UploadSource {
  /** 待上传的内存数据或可读文件流。 */
  content: Buffer | Readable
  /** 原始文件名，用于返回显示名称和确定扩展名。 */
  fileName: string
  /** 调用方提供的文件 MIME 类型。 */
  fileType: string
  /** 存储根目录下的业务子目录，省略时直接写入根目录。 */
  path?: string
}

/** 写入成功后由存储服务汇总的文件信息。 */
export interface StoredFile {
  /** 相对于存储根目录的唯一标识，用于删除或读取。 */
  key: string
  /** 上传时提供的原始文件名。 */
  fileName: string
  /** 上传时提供的文件 MIME 类型。 */
  fileType: string
  /** 当前适配器返回的文件访问地址。 */
  fileUrl: string
  /** 写入时统计的实际字节数。 */
  fileSize: number
  /** 可识别媒体的像素宽高，无法解析时为空。 */
  dimensions?: MediaDimensions
}

/** 公共存储服务传给适配器的写入参数。 */
export interface StorageWriteInput {
  /** 已生成并校验的相对存储标识。 */
  key: string
  /** 待适配器完整消费的二进制流。 */
  content: Readable
  /** 写入时使用的文件 MIME 类型。 */
  fileType: string
}

/** 存储介质统一实现的读写接口，文件元数据由存储服务汇总。 */
export interface StorageAdapter {
  /**
   * 按指定标识写入完整文件流，成功后返回访问地址。
   * 写入失败时尝试清理本次产生的部分文件，再抛出写入错误。
   * @param input 写入标识、文件流和 MIME 类型
   */
  put(input: StorageWriteInput): Promise<{ fileUrl: string }>

  /**
   * 删除指定文件。文件已不存在时视为删除成功，允许重试。
   * @param key 上传返回的相对存储标识
   */
  remove(key: string): Promise<void>

  /**
   * 读取指定范围内的字节，用于解析已存储文件的媒体信息。
   * @param key 上传返回的相对存储标识
   * @param offset 从零开始的字节偏移量
   * @param length 最多读取的字节数
   * @returns 实际读取的字节，结果可以短于请求长度
   */
  readRange(key: string, offset: number, length: number): Promise<Buffer>
}
