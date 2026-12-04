import { Injectable, NotFoundException } from '@nestjs/common'
import { Resource, ResourceTemplate } from '@nestjs/mcp'

const reports = new Map([
  ['2026-10', { completed: 18, open: 4 }],
  ['2026-11', { completed: 24, open: 6 }],
])

@Injectable()
export class DemoResource {
  /** 返回演示报表可读取的月份。 */
  @Resource({
    uri: 'vivy://demo/reports',
    title: '演示报表目录',
    description: '列出已有演示工单数据的月份。',
    mimeType: 'application/json',
  })
  reportCatalog() {
    return { months: [...reports.keys()] }
  }

  /** 根据资源 URI 中的月份返回演示数据。 */
  @ResourceTemplate({
    uriTemplate: 'vivy://demo/reports/{month}',
    title: '按月读取演示报表',
    description: '按 YYYY-MM 格式的月份读取演示工单数据。',
    mimeType: 'application/json',
  })
  monthlyReport({ month }: { month: string }) {
    const report = reports.get(month)
    if (!report) throw new NotFoundException('未找到该月份的演示报表')

    return { month, ...report }
  }
}
