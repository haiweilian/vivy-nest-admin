import { Module } from '@nestjs/common'
import { MulterModule } from '@nestjs/platform-express'
import { TypeOrmModule } from '@nestjs/typeorm'
import { StorageService } from '@vivy/storage'

import { SysFile } from './file/entities/sys-file.entity.js'
import { FileController } from './file/file.controller.js'
import { FileService } from './file/file.service.js'
import { createMulterStorage } from './multer.storage.js'

@Module({
  imports: [
    TypeOrmModule.forFeature([SysFile]),
    MulterModule.registerAsync({
      useFactory: (storage: StorageService) => ({
        storage: createMulterStorage(storage),
        defParamCharset: 'utf8',
      }),
      inject: [StorageService],
    }),
  ],
  controllers: [FileController],
  providers: [FileService],
  exports: [FileService],
})
export class FileModule {}
