import { Injectable } from '@nestjs/common'
import { Tool } from '@nestjs/mcp'
import { BaseStatusEnum } from '@vivy-common/core'
import { OperType } from '@vivy-common/logger'
import { RequirePermissions } from '@vivy-common/security'
import * as z from 'zod'
import { OperLogService } from '../../monitor/oper-log/oper-log.service.js'

const listOperLogSchema = z.object({
  page: z.int().min(1).default(1).describe('当前页数'),
  limit: z.int().min(1).max(50).default(10).describe('每页条数'),
  title: z.string().optional().describe('模块标题，支持模糊匹配'),
  operType: z.enum(OperType).optional().describe('操作类型，如 1 查询、2 新增、3 修改、4 删除'),
  operName: z.string().optional().describe('操作人员，支持模糊匹配'),
  operStatus: z.enum(BaseStatusEnum).optional().describe('操作状态，0 成功、1 失败'),
  requestUrl: z.string().optional().describe('请求地址，支持模糊匹配'),
  createTime: z
    .array(z.string())
    .length(2)
    .optional()
    .describe('操作时间范围，按开始、结束顺序，格式 YYYY-MM-DD HH:mm:ss'),
})

@Injectable()
export class OperLogTool {
  constructor(private operLogService: OperLogService) {}

  /** 分页查询操作日志摘要。 */
  @Tool({
    name: 'list_oper_logs',
    annotations: { title: '查询操作日志', readOnlyHint: true },
    description: '按操作人员、模块、操作类型、状态或时间范围查询操作日志，最新记录优先。',
    inputSchema: listOperLogSchema,
  })
  @RequirePermissions('monitor:operlog:list')
  async list(operLog: z.infer<typeof listOperLogSchema>) {
    const { items, meta } = await this.operLogService.list(operLog)
    return {
      items: items.map(({ operId, title, operType, operName, operStatus, requestMethod, createTime }) => ({
        operId,
        title,
        operType,
        operName,
        operStatus,
        requestMethod,
        createTime,
      })),
      meta,
    }
  }
}
