import { Body, Controller, Get, Post, Query, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common'
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { AjaxResult, UserName } from '@vivy/core'
import { Log, OperType } from '@vivy/logger'
import { Base64FileInterceptor, type UploadSource } from '@vivy/storage'
import type { StoredUpload } from '../multer.storage.js'
import { ListFileDto } from './dto/file.dto.js'
import type { SysFile } from './entities/sys-file.entity.js'
import { FileService } from './file.service.js'

/**
 * 文件管理
 * @author vivy
 */
@ApiTags('文件管理')
@ApiBearerAuth()
@Controller('files')
export class FileController {
  constructor(private fileService: FileService) {}

  /**
   * 文件列表
   * @param file 文件信息
   * @returns 文件列表
   */
  @Get()
  async list(@Query() file: ListFileDto): Promise<AjaxResult> {
    return AjaxResult.success(await this.fileService.list(file))
  }

  /**
   * 文件用途选项
   * @returns 文件用途选项列表
   */
  @Get('use-options')
  async useOptions(): Promise<AjaxResult> {
    return AjaxResult.success(await this.fileService.useOptions())
  }

  /**
   * 单个文件上传
   */
  @Post('upload')
  @Log({ title: '文件管理', operType: OperType.INSERT, isSaveRequestData: false, isSaveResponseData: false })
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile() file: StoredUpload | undefined,
    @Body('fileUse') fileUse: unknown,
    @UserName() userName: string
  ): Promise<AjaxResult<SysFile>> {
    const [record] = await this.fileService.addUploads(file ? [file.storedFile] : [], fileUse, userName)
    return AjaxResult.success(record)
  }

  /**
   * 多个文件上传
   */
  @Post('uploads')
  @Log({ title: '文件管理', operType: OperType.INSERT, isSaveRequestData: false, isSaveResponseData: false })
  @UseInterceptors(FilesInterceptor('files'))
  async uploads(
    @UploadedFiles() files: StoredUpload[] = [],
    @Body('fileUse') fileUse: unknown,
    @UserName() userName: string
  ): Promise<AjaxResult<SysFile[]>> {
    return AjaxResult.success(
      await this.fileService.addUploads(
        files.map((file) => file.storedFile),
        fileUse,
        userName
      )
    )
  }

  /**
   * Base64文件上传
   */
  @Post('upload-base64')
  @Log({ title: '文件管理', operType: OperType.INSERT, isSaveRequestData: false, isSaveResponseData: false })
  @UseInterceptors(Base64FileInterceptor, FileInterceptor('file'))
  async uploadBase64(
    @Body('file') base64File: UploadSource | undefined,
    @UploadedFile() file: StoredUpload | undefined,
    @Body('fileUse') fileUse: string | undefined,
    @UserName() userName: string
  ): Promise<AjaxResult<SysFile>> {
    if (!Buffer.isBuffer(base64File?.content)) return this.upload(file, fileUse, userName)
    return AjaxResult.success(await this.fileService.upload({ ...base64File, fileUse }, userName))
  }
}
