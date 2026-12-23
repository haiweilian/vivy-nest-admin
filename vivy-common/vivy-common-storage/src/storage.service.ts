import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { Inject, Injectable } from '@nestjs/common'
import { MEDIA_HEADER_BYTES, readMediaDimensions } from './media-dimensions.js'
import { STORAGE_OPTIONS } from './storage.constants.js'
import type { StorageOptions, StoredFile, UploadSource } from './storage.interface.js'
import { createStorageKey, validateStorageKey } from './storage.utils.js'

@Injectable()
export class StorageService {
  constructor(@Inject(STORAGE_OPTIONS) private readonly options: StorageOptions) {}

  /** 流式写入文件，返回存储地址、实际字节数和可解析的媒体尺寸。 */
  async upload(source: UploadSource): Promise<StoredFile> {
    const { adapter } = this.options
    const key = createStorageKey(source)
    const { content, fileName, fileType } = source
    const input = Buffer.isBuffer(content) ? Readable.from([content], { objectMode: false }) : content
    const header = Buffer.allocUnsafe(
      Buffer.isBuffer(content) ? Math.min(content.length, MEDIA_HEADER_BYTES) : MEDIA_HEADER_BYTES
    )
    let fileSize = 0

    const stream = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        if (fileSize < header.length) chunk.copy(header, fileSize)
        fileSize += chunk.length
        callback(null, chunk)
      },
    })

    const transfer = pipeline(input, stream)
    const write = Promise.resolve().then(() => adapter.put({ key, content: stream, fileType }))
    let fileUrl: string

    try {
      const [stored] = await Promise.all([write, transfer])
      fileUrl = stored.fileUrl
    } catch (error) {
      stream.destroy(error as Error)
      await Promise.allSettled([write, transfer])
      throw error
    }

    const dimensions = await readMediaDimensions(
      header.subarray(0, Math.min(fileSize, header.length)),
      fileSize,
      (offset, length) => adapter.readRange(key, offset, length)
    ).catch(() => undefined)

    return { key, fileName, fileType, fileUrl, fileSize, dimensions }
  }

  /** 按上传结果返回的存储标识删除文件。 */
  async remove(key: string): Promise<void> {
    validateStorageKey(key)
    await this.options.adapter.remove(key)
  }
}
