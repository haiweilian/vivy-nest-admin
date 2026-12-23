import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { ServiceException } from '@vivy/core'
import { InvalidStoragePathError, StorageService, type StoredFile, type UploadSource } from '@vivy/storage'
import { isNotEmpty } from 'class-validator'
import { paginate, Pagination } from 'nestjs-typeorm-paginate'
import { In, Like, Repository } from 'typeorm'
import type { ListFileDto } from './dto/file.dto.js'
import { SysFile } from './entities/sys-file.entity.js'

/**
 * 文件管理
 * @author vivy
 */
@Injectable()
export class FileService {
  private readonly logger = new Logger(FileService.name)

  constructor(
    @InjectRepository(SysFile)
    private fileRepository: Repository<SysFile>,
    private readonly storage: StorageService
  ) {}

  /**
   * 文件列表
   * @param file 文件信息
   * @returns 文件列表
   */
  async list(file: ListFileDto): Promise<Pagination<SysFile>> {
    return paginate<SysFile>(
      this.fileRepository,
      {
        page: file.page,
        limit: file.limit,
      },
      {
        where: {
          fileUse: file.fileUse,
          fileUrl: isNotEmpty(file.fileUrl) ? Like(`%${file.fileUrl}%`) : undefined,
        },
        order: {
          createTime: 'DESC',
        },
      }
    )
  }

  /**
   * 文件用途选项
   * @returns 文件用途选项列表
   */
  async useOptions(): Promise<string[]> {
    const data = await this.fileRepository.find({ select: { fileUse: true } })
    return [...new Set(data.map((item) => item.fileUse))]
  }

  /**
   * 上传后端生成的文件并返回写入的文件记录。
   */
  async upload({ fileUse, ...source }: UploadSource & { fileUse?: string }, userName: string): Promise<SysFile> {
    const use = this.resolveFileUse(fileUse)
    const file = await this.storage.upload(source).catch((error) => {
      if (error instanceof InvalidStoragePathError) throw new ServiceException(error.message)
      throw error
    })
    const [record] = await this.addUploads([file], use, userName)
    return record
  }

  /**
   * 登记上传结果并按上传顺序返回实际写入的文件记录。
   */
  async addUploads(files: StoredFile[], fileUse: unknown, userName: string): Promise<SysFile[]> {
    if (!files.length) {
      throw new ServiceException('请选择要上传的文件')
    }

    try {
      const use = this.resolveFileUse(fileUse)

      return await this.fileRepository.manager.transaction(async (manager) => {
        const repository = manager.getRepository(SysFile)
        const records = files.map((file) =>
          repository.create({
            fileUse: use,
            fileUrl: file.fileUrl,
            fileName: file.fileName,
            fileSize: file.fileSize,
            fileType: file.fileType,
            fileWidth: file.dimensions?.width ?? null,
            fileHeight: file.dimensions?.height ?? null,
            createBy: userName,
            updateBy: userName,
          })
        )
        const saved = await repository.save(records)
        const rows = await repository.findBy({ fileId: In(saved.map((row) => row.fileId)) })
        const rowsById = new Map(rows.map((row) => [String(row.fileId), row]))

        return saved.map(({ fileId }) => {
          const row = rowsById.get(String(fileId))
          if (!row) throw new ServiceException('读取上传后的文件记录失败')
          return row
        })
      })
    } catch (error) {
      const results = await Promise.allSettled(files.map((file) => this.storage.remove(file.key)))
      for (const result of results) {
        if (result.status === 'rejected') {
          this.logger.error('回收登记失败的上传文件时出错', result.reason)
        }
      }
      throw error
    }
  }

  /**
   * 解析文件用途
   * @param fileUse 文件用途
   * @returns 文件用途
   */
  private resolveFileUse(fileUse: unknown): string {
    if (fileUse === undefined) return '通用'
    if (typeof fileUse !== 'string' || fileUse.trim().length > 100) {
      throw new ServiceException('文件用途必须是长度不超过 100 的文本')
    }
    return fileUse.trim() || '通用'
  }
}
