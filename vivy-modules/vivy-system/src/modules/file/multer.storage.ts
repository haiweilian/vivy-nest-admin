import { ServiceException } from '@vivy/core'
import { InvalidStoragePathError, type StorageService, type StoredFile } from '@vivy/storage'
import type { StorageEngine } from 'multer'

export interface StoredUpload extends Express.Multer.File {
  storedFile: StoredFile
}

/** 将 HTTP 文件流交给业务存储，并配合 Multer 清理未完成的请求。 */
export function createMulterStorage(storage: StorageService): StorageEngine {
  return {
    _handleFile(req, file, cb) {
      const body: { path?: string } | undefined = req.body
      const { stream, originalname, mimetype } = file
      void storage.upload({ content: stream, fileName: originalname, fileType: mimetype, path: body?.path }).then(
        (storedFile) => {
          const info: Partial<StoredUpload> = {
            storedFile,
            filename: storedFile.key.split('/').at(-1),
            path: storedFile.key,
            size: storedFile.fileSize,
          }
          cb(null, info)
        },
        (error) => cb(error instanceof InvalidStoragePathError ? new ServiceException(error.message) : error)
      )
    },
    _removeFile(_req, file: StoredUpload, cb) {
      const { storedFile } = file
      if (!storedFile) return cb(null)
      void storage.remove(storedFile.key).then(() => cb(null), cb)
    },
  }
}
