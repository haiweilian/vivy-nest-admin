import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres'
import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common'
import { ConfigService } from '@vivy-common/config'
import pg from 'pg'

interface DatasourceOptions {
  host: string
  port: number
  username: string
  password: string
  database: string
}

/** 框架检查点使用独立schema与连接池，不接触TypeORM私有连接 */
@Injectable()
export class ChatCheckpointService implements OnApplicationShutdown {
  private logger = new Logger(ChatCheckpointService.name)
  private pool: pg.Pool
  private setup?: Promise<PostgresSaver>

  constructor(config: ConfigService) {
    const options = config.get<DatasourceOptions>('datasource.defalut')
    this.pool = new pg.Pool({
      host: options.host,
      port: options.port,
      user: options.username,
      password: options.password,
      database: options.database,
      max: 5,
    })
    this.pool.on('error', () => this.logger.error('AI检查点连接中断'))
  }

  /** 并发共享初始化；失败后允许下一次请求重新连接 */
  get() {
    this.setup ??= (async () => {
      const saver = new PostgresSaver(this.pool, undefined, { schema: 'ai_chat_checkpoint' })
      await saver.setup()
      return saver
    })().catch((error) => {
      this.setup = undefined
      throw error
    })
    return this.setup
  }

  /** 应用关闭后释放Saver连接池 */
  async onApplicationShutdown() {
    await this.pool.end()
  }
}
