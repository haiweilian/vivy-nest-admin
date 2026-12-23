import { randomUUID } from 'node:crypto'
import { extname } from 'node:path'
import mime from 'mime'
import type { UploadSource } from './storage.interface.js'

/** 上传目录或存储标识无效时抛出的错误。 */
export class InvalidStoragePathError extends Error {
  constructor() {
    super('上传目录格式不正确')
  }
}

/** 校验存储标识是否为由斜杠分隔的相对路径。 */
export function validateStorageKey(key: string): void {
  if (
    typeof key !== 'string' ||
    key
      .split('/')
      .some(
        (segment) => !segment || segment === '.' || segment === '..' || segment.includes('\\') || segment.includes('\0')
      )
  ) {
    throw new InvalidStoragePathError()
  }
}

/** 从业务子目录和文件扩展名生成唯一的存储标识。 */
export function createStorageKey({ path, fileName, fileType }: UploadSource): string {
  const directory = path ?? ''
  if (typeof directory !== 'string') throw new InvalidStoragePathError()

  const fallbackExtension = fileName.includes('.') ? undefined : mime.getExtension(fileType)
  const extension = fallbackExtension ? `.${fallbackExtension}` : extname(fileName)
  const name = `${Date.now()}${randomUUID().replace(/-/g, '')}${extension}`
  const key = [...directory.split('/').filter(Boolean), name].join('/')
  validateStorageKey(key)
  return key
}

/** 按顺序拼接域名、访问前缀和存储标识，跳过空片段。 */
export function joinStorageUrl(...parts: (string | undefined)[]): string {
  return parts
    .map((part) => part?.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/')
}
