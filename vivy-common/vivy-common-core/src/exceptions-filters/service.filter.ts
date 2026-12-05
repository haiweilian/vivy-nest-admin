import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common'
import { McpExecutionContext } from '@nestjs/mcp'
import { Request, Response } from 'express'
import { AjaxResult } from '../class/ajax-result.js'
import { NotPermissionException } from '../exceptions/auth/not-permission.exception.js'
import { NotRoleException } from '../exceptions/auth/not-role.exception.js'
import { ServiceException } from '../exceptions/service.exception.js'
import { ValidatorException } from '../exceptions/validator.exception.js'

/**
 * 业务逻辑异常过滤器
 */
@Catch(ServiceException)
export class ServiceExceptionFilter implements ExceptionFilter {
  private logger = new Logger(ServiceExceptionFilter.name)

  catch(exception: ServiceException, host: ArgumentsHost) {
    const type = host.getType<string>()
    if (type !== 'http' && type !== 'mcp') throw exception

    const ctx = type === 'http' ? host.switchToHttp() : undefined
    const request = ctx ? ctx.getRequest<Request>() : McpExecutionContext.create(host).getRequest<Request>()
    if (!request) throw exception

    const response = ctx?.getResponse<Response>()
    response?.status(HttpStatus.OK)

    const respond = (result: AjaxResult) => {
      if (response) return response.json(result)
      throw new ServiceException(result.message, result.code)
    }

    if (exception instanceof NotRoleException) {
      return respond(this.NotRoleException(exception, request))
    }

    if (exception instanceof NotPermissionException) {
      return respond(this.NotPermissionException(exception, request))
    }

    if (exception instanceof ValidatorException) {
      return respond(this.ValidatorException(exception, request))
    }

    return respond(this.DefaultException(exception, request))
  }

  /**
   * 默认异常
   */
  private DefaultException(exception: ServiceException, request: Request): AjaxResult {
    this.logger.error({ url: request.url, message: exception.getMessage() })
    return AjaxResult.error(exception.getMessage(), exception.getCode())
  }

  /**
   * 未能通过的角色认证异常
   */
  private NotRoleException(exception: NotRoleException, request: Request): AjaxResult {
    this.logger.error({ url: request.url, message: `角色权限校验失败：${exception.getMessage()}` })
    return AjaxResult.error('没有访问权限，请联系管理员授权', exception.getCode())
  }

  /**
   * 未能通过的权限认证异常
   */
  private NotPermissionException(exception: NotPermissionException, request: Request): AjaxResult {
    this.logger.error({ url: request.url, message: `权限码校验失败：${exception.getMessage()}` })
    return AjaxResult.error('没有访问权限，请联系管理员授权', exception.getCode())
  }

  /**
   * 未能通过的验证异常
   */
  private ValidatorException(exception: ValidatorException, request: Request): AjaxResult {
    this.logger.error({ url: request.url, body: request.body, query: request.query, message: exception.getMessage() })
    return AjaxResult.error(exception.getMessage(), exception.getCode())
  }
}
