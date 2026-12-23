import type { ExecutionContext } from '@nestjs/common'
import { of } from 'rxjs'
import { describe, expect, it, vi } from 'vitest'
import { Base64FileInterceptor } from './base64.interceptor.js'

function createContext(body: { file?: unknown; path?: unknown; fileUse?: unknown }, contentType = 'application/json') {
  const request = { body, is: (type: string) => type === contentType }
  const context = { switchToHttp: () => ({ getRequest: () => request }) } as ExecutionContext
  const next = { handle: vi.fn(() => of(null)) }
  return { context, next }
}

describe('Base64FileInterceptor', () => {
  it('将 Data URL 转为存储输入并保留业务字段', () => {
    const body = { file: 'data:IMAGE/PNG;base64,Y Q==\n', path: 'avatar', fileUse: '系统' }
    const { context, next } = createContext(body)

    new Base64FileInterceptor().intercept(context, next)

    expect(body).toEqual({
      file: { content: Buffer.from('a'), fileName: 'base64.png', fileType: 'image/png', path: 'avatar' },
      path: 'avatar',
      fileUse: '系统',
    })
    expect(next.handle).toHaveBeenCalledOnce()
  })

  it('将 multipart 请求交给后续拦截器', () => {
    const body = { file: '普通表单字段' }
    const { context, next } = createContext(body, 'multipart/form-data')

    new Base64FileInterceptor().intercept(context, next)

    expect(body.file).toBe('普通表单字段')
    expect(next.handle).toHaveBeenCalledOnce()
  })

  it.each([
    [{ file: 'aA==' }, 'Base64 文件格式不正确'],
    [{ file: 'data:image/png;base64,!' }, 'Base64 文件内容无效'],
    [{ file: 'data:image/png;base64,YQ==', path: ['avatar'] }, '上传目录格式不正确'],
  ])('拒绝错误的上传参数 %o', (body, message) => {
    const { context, next } = createContext(body)

    expect(() => new Base64FileInterceptor().intercept(context, next)).toThrow(message)
    expect(next.handle).not.toHaveBeenCalled()
  })
})
