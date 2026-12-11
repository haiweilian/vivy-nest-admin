import { Injectable } from '@nestjs/common'
import { Tool } from '@nestjs/mcp'
import { BaseStatusEnum } from '@vivy-common/core'
import { RequirePermissions } from '@vivy-common/security'
import * as z from 'zod'
import { LoginLogService } from '../../monitor/login-log/login-log.service.js'

const listLoginLogSchema = z.object({
  page: z.int().min(1).default(1).describe('当前页数'),
  limit: z.int().min(1).max(50).default(10).describe('每页条数'),
  loginName: z.string().optional().describe('用户账号，支持模糊匹配'),
  loginStatus: z.enum(BaseStatusEnum).optional().describe('登录状态，0 成功、1 失败'),
  createTime: z
    .array(z.string())
    .length(2)
    .optional()
    .describe('登录时间范围，按开始、结束顺序，格式 YYYY-MM-DD HH:mm:ss'),
})

@Injectable()
export class LoginLogTool {
  constructor(private loginLogService: LoginLogService) {}

  /** 分页查询登录日志摘要。 */
  @Tool({
    name: 'list_login_logs',
    annotations: { title: '查询登录日志', readOnlyHint: true },
    description: '按用户账号、登录状态或时间范围查询登录日志，最新记录优先。',
    inputSchema: listLoginLogSchema,
  })
  @RequirePermissions('monitor:loginlog:list')
  async list(loginLog: z.infer<typeof listLoginLogSchema>) {
    const { items, meta } = await this.loginLogService.list(loginLog)
    return {
      items: items.map(({ loginId, loginName, loginType, loginStatus, os, browser, createTime }) => ({
        loginId,
        loginName,
        loginType,
        loginStatus,
        os,
        browser,
        createTime,
      })),
      meta,
    }
  }
}
