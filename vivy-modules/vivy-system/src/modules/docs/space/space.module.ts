import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { UserModule } from '@/modules/system/user/user.module.js'
import { DocSpacePage } from './entities/doc-space-page.entity.js'
import { DocSpaceShare } from './entities/doc-space-share.entity.js'
import { DocSpace } from './entities/doc-space.entity.js'
import { SpaceShareController } from './space-share.controller.js'
import { SpaceController } from './space.controller.js'
import { SpaceService } from './space.service.js'

@Module({
  imports: [TypeOrmModule.forFeature([DocSpace, DocSpacePage, DocSpaceShare]), UserModule],
  controllers: [SpaceController, SpaceShareController],
  providers: [SpaceService],
})
export class SpaceModule {}
