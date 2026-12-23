import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common'
import { ServiceException } from '@vivy/core'
import type { Request } from 'express'
import mime from 'mime'
import type { UploadSource } from '../storage.interface.js'

/** 将请求体的 Base64 Data URL 转换为可直接上传的文件源。 */
@Injectable()
export class Base64FileInterceptor implements NestInterceptor {
  /** 保留请求体中的其他字段，multipart 请求继续交给文件上传拦截器。 */
  intercept(context: ExecutionContext, next: CallHandler): ReturnType<CallHandler['handle']> {
    const request = context.switchToHttp().getRequest<Request>()
    const file: unknown = request.body?.file
    if (!file || request.is('multipart/form-data')) return next.handle()

    const match = typeof file === 'string' && /^data:([\w.+-]+\/[\w.+-]+);base64,([\s\S]*)$/i.exec(file)
    if (!match) throw new ServiceException('Base64 文件格式不正确')

    const fileType = match[1].toLowerCase()
    const data = match[2].replace(/\s/g, '')
    if (
      !/^[A-Za-z0-9+/]*={0,2}$/.test(data) ||
      data.length % 4 === 1 ||
      (data.includes('=') && data.length % 4 !== 0)
    ) {
      throw new ServiceException('Base64 文件内容无效')
    }

    const path: unknown = request.body.path
    if (path !== undefined && typeof path !== 'string') throw new ServiceException('上传目录格式不正确')

    const extension = mime.getExtension(fileType) ?? fileType.split('/')[1]
    request.body.file = {
      content: Buffer.from(data, 'base64'),
      fileName: `base64.${extension}`,
      fileType,
      path: typeof path === 'string' ? path : undefined,
    } satisfies UploadSource

    return next.handle()
  }
}
