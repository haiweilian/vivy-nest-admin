import { Readable } from 'node:stream'
import { DeleteObjectCommand, GetObjectCommand, S3Client, type S3ClientConfig } from '@aws-sdk/client-s3'
import { Upload } from '@aws-sdk/lib-storage'
import { Logger } from '@nestjs/common'
import type { StorageAdapter, StorageWriteInput } from '../storage.interface.js'
import { joinStorageUrl } from '../storage.utils.js'

export interface S3StorageOptions extends S3ClientConfig {
  /** 对象所在的存储桶。 */
  bucket: string
  /** 对外访问对象的地址前缀，可以是存储桶域名或 CDN 地址。 */
  domain: string
}

export class S3StorageAdapter implements StorageAdapter {
  private readonly client: S3Client
  private readonly bucket: string
  private readonly domain: string
  private readonly logger = new Logger(S3StorageAdapter.name)

  constructor({ bucket, domain, ...options }: S3StorageOptions) {
    this.bucket = bucket
    this.domain = domain
    this.client = new S3Client({ requestChecksumCalculation: 'WHEN_REQUIRED', ...options })
  }

  /** 写入长度可能未知的文件流，由 SDK 在失败时中止分片上传。 */
  async put({ key, content, fileType }: StorageWriteInput): Promise<{ fileUrl: string }> {
    try {
      await new Upload({
        client: this.client,
        queueSize: 1,
        params: { Bucket: this.bucket, Key: key, Body: content, ContentType: fileType },
      }).done()
    } catch (error) {
      content.destroy(error as Error)
      await this.remove(key).catch((cleanupError) => this.logger.error('清理写入失败的 S3 对象时出错', cleanupError))
      throw error
    }

    return { fileUrl: joinStorageUrl(this.domain, key.split('/').map(encodeURIComponent).join('/')) }
  }

  /** 删除指定存储标识对应的对象。 */
  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }))
  }

  /** 使用 Range 请求读取对象的一段字节，响应未返回范围时释放响应流。 */
  async readRange(key: string, offset: number, length: number): Promise<Buffer> {
    const { Body, $metadata } = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Range: `bytes=${offset}-${offset + length - 1}`,
      })
    )
    if (!(Body instanceof Readable)) return Buffer.alloc(0)
    if ($metadata.httpStatusCode !== 206) {
      Body.destroy()
      return Buffer.alloc(0)
    }

    const buffer = Buffer.alloc(length)
    let total = 0
    for await (const chunk of Body as AsyncIterable<Buffer>) {
      total += chunk.copy(buffer, total)
      if (total === length) break
    }
    return buffer.subarray(0, total)
  }
}
