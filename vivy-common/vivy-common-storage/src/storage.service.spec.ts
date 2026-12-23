import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { Module } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DiskStorageAdapter } from './adapters/disk.adapter.js'
import { StorageModule } from './storage.module.js'
import { StorageService } from './storage.service.js'

describe('公共存储服务', () => {
  let path: string

  beforeEach(async () => {
    path = await mkdtemp(join(tmpdir(), 'vivy-storage-'))
  })

  afterEach(async () => {
    await rm(path, { recursive: true, force: true })
  })

  it('独立于文件表，以流式输入计算实际字节数和媒体尺寸', async () => {
    const storageToken = Symbol('storage')

    @Module({ providers: [{ provide: storageToken, useExisting: StorageService }] })
    class ConsumerModule {}

    const module = await Test.createTestingModule({
      imports: [
        StorageModule.forRoot({ adapter: new DiskStorageAdapter({ path, prefix: '/uploads' }) }),
        ConsumerModule,
      ],
    }).compile()

    try {
      const storage = module.select(ConsumerModule).get<StorageService>(storageToken, { strict: true })
      const image = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2UAAAAASUVORK5CYII=',
        'base64'
      )
      const file = await storage.upload({
        content: Readable.from([image.subarray(0, 12), image.subarray(12)], { objectMode: false }),
        fileName: '预览.png',
        fileType: 'image/png',
        path: 'previews',
      })

      expect(file).toEqual({
        key: expect.stringMatching(/^previews\/.+\.png$/),
        fileUrl: `/uploads/${file.key}`,
        fileName: '预览.png',
        fileType: 'image/png',
        fileSize: image.length,
        dimensions: { width: 1, height: 1 },
      })
      expect(await readFile(join(path, file.key))).toEqual(image)
      await storage.remove(file.key)
      await storage.remove(file.key)
      expect(await readdir(join(path, 'previews'))).toEqual([])
    } finally {
      await module.close()
    }
  })

  it('等待读取失败的流完成清理后再返回错误', async () => {
    const storage = new StorageService({ adapter: new DiskStorageAdapter({ path, prefix: '/uploads' }) })
    const error = new Error('文件流中断')
    const content = Readable.from(
      (async function* () {
        yield Buffer.from('部分内容')
        throw error
      })(),
      { objectMode: false }
    )

    await expect(storage.upload({ content, fileName: 'partial.txt', fileType: 'text/plain' })).rejects.toBe(error)
    expect(await readdir(path)).toEqual([])
  })
})
