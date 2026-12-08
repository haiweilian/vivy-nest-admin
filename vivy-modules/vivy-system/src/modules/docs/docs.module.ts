import { Module } from '@nestjs/common'

import { SpaceModule } from './space/space.module.js'

/**
 * 文档模块
 * @author vivy
 */
@Module({
  imports: [SpaceModule],
})
export class DocsModule {}
