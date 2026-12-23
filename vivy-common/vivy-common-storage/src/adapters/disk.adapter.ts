import { createWriteStream, mkdirSync } from 'node:fs'
import { open, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Logger } from '@nestjs/common'
import type { StorageAdapter, StorageWriteInput } from '../storage.interface.js'
import { joinStorageUrl, validateStorageKey } from '../storage.utils.js'

export interface DiskStorageOptions {
  /** 本地存储根目录。 */
  path: string
  /** 应用对外提供静态文件的 URL 前缀。 */
  prefix: string
  /** 访问域名，省略时返回以斜杠开头的相对地址。 */
  domain?: string
}

export class DiskStorageAdapter implements StorageAdapter {
  private readonly logger = new Logger(DiskStorageAdapter.name)

  constructor(private readonly options: DiskStorageOptions) {}

  /** 创建本地文件并写入完整数据流，失败时删除本次写入的部分内容。 */
  async put({ key, content }: StorageWriteInput): Promise<{ fileUrl: string }> {
    const filePath = this.getFilePath(key)
    mkdirSync(dirname(filePath), { recursive: true })
    const output = createWriteStream(filePath, { flags: 'wx' })
    let created = false
    output.once('open', () => {
      created = true
    })

    try {
      await pipeline(content, output)
    } catch (error) {
      if (created) {
        await this.remove(key).catch((cleanupError) => this.logger.error('清理写入失败的本地文件时出错', cleanupError))
      }
      throw error
    }

    const url = joinStorageUrl(this.options.domain, this.options.prefix, key)
    return { fileUrl: this.options.domain ? url : `/${url}` }
  }

  /** 删除指定标识对应的本地文件，文件已不存在时直接完成。 */
  async remove(key: string): Promise<void> {
    try {
      await unlink(this.getFilePath(key))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }

  /** 从本地文件的指定字节偏移量开始读取，读到文件末尾时返回已读内容。 */
  async readRange(key: string, offset: number, length: number): Promise<Buffer> {
    const handle = await open(this.getFilePath(key), 'r')
    try {
      const buffer = Buffer.alloc(length)
      let total = 0
      while (total < length) {
        const { bytesRead } = await handle.read(buffer, total, length - total, offset + total)
        if (bytesRead === 0) break
        total += bytesRead
      }
      return buffer.subarray(0, total)
    } finally {
      await handle.close()
    }
  }

  /** 校验存储标识并拼接磁盘路径。 */
  private getFilePath(key: string): string {
    validateStorageKey(key)
    return join(this.options.path, key)
  }
}
