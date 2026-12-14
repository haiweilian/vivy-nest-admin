import { HttpService } from '@nestjs/axios'
import { HttpStatus, Injectable } from '@nestjs/common'
import { ConfigService } from '@vivy/config'
import { SecurityContext, ServiceException } from '@vivy/core'
import type { AjaxResult } from '@vivy/core'

/**
 * 内部服务调用
 *
 * - 服务地址来自各应用 `config.yaml` 的 `api.<目标服务名>`，
 *   该 key 必须等于目标服务的 `app.name`，属于部署拓扑，不由包内置默认值。
 * - 透传当前登录用户的令牌，被调方按普通登录校验处理，操作人即真实用户。
 * - 拿不到令牌时直接报错，不静默发起匿名请求。
 */
@Injectable()
export abstract class RemoteService {
  constructor(
    private http: HttpService,
    private config: ConfigService,
    private securityContext: SecurityContext
  ) {}

  /** 向内部服务发送 POST 请求并解包响应 */
  protected async post<T>(service: string, path: string, body: unknown): Promise<T> {
    const address = this.config.get<{ host: string; port: number }>(`api.${service}`)
    if (!address) throw new ServiceException(`未配置服务地址 ${service}`)

    const request = this.securityContext.getRequest()
    const token = request ? this.securityContext.getToken(request) : undefined
    if (!token) throw new ServiceException(`调用 ${service} 缺少登录令牌`)

    const { data } = await this.http.axiosRef
      .post<AjaxResult<T>>(`http://${address.host}:${address.port}${path}`, body, {
        headers: {
          authorization: `Bearer ${token}`,
        },
      })
      .catch(() => {
        throw new ServiceException(`调用 ${service} 失败`)
      })

    // 上游业务码原样抛出，调用方能看到真实的失败原因（如 401 登录态失效）
    if (data?.code !== HttpStatus.OK) throw new ServiceException(data?.message || `调用 ${service} 失败`, data?.code)
    return data.data
  }
}
