import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { BaseStatusEnum, ServiceException } from '@vivy-common/core'
import { TokenService } from '@vivy-common/security'
import { isNotEmpty } from 'class-validator'
import { Request } from 'express'
import { nanoid } from 'nanoid'
import { paginate, Pagination } from 'nestjs-typeorm-paginate'
import { In, Like, Repository } from 'typeorm'
import { UserResolveService } from '../../system/user/user-resolve.service.js'
import type { UserNickNameFields } from '../../system/user/user-resolve.service.js'
import {
  CreateDocSpaceDto,
  CreateDocSpacePageDto,
  CreateDocSpaceShareDto,
  ListDocSpaceDto,
  MoveDocSpacePageDto,
  UpdateDocSpaceDto,
  UpdateDocSpacePageDto,
} from './dto/doc-space.dto.js'
import { DocSpacePage } from './entities/doc-space-page.entity.js'
import { DocSpaceShare } from './entities/doc-space-share.entity.js'
import { DocSpace } from './entities/doc-space.entity.js'
import { DOC_SPACE_PAGE_ROOT_ID, DocSpaceShareAccessEnum } from './space.constants.js'
import type { DocSpaceListItem, DocSpacePageNode, DocSpaceShareMeta } from './space.types.js'

/**
 * 文档空间
 * @author vivy
 */
@Injectable()
export class SpaceService {
  constructor(
    @InjectRepository(DocSpace)
    private spaceRepository: Repository<DocSpace>,
    @InjectRepository(DocSpacePage)
    private pageRepository: Repository<DocSpacePage>,
    @InjectRepository(DocSpaceShare)
    private shareRepository: Repository<DocSpaceShare>,
    private userResolveService: UserResolveService,
    private tokenService: TokenService
  ) {}

  /**
   * 文档空间列表
   * @param space 空间信息
   * @returns 空间列表
   */
  async list(space: ListDocSpaceDto): Promise<Pagination<DocSpaceListItem>> {
    const result = await paginate<DocSpace>(
      this.spaceRepository,
      {
        page: space.page,
        limit: space.limit,
      },
      {
        where: {
          spaceTitle: isNotEmpty(space.spaceTitle) ? Like(`%${space.spaceTitle}%`) : undefined,
        },
        order: {
          updateTime: 'DESC',
        },
      }
    )

    const spaceIds = result.items.map((item) => item.spaceId)
    const countMap = new Map<string, number>()
    if (spaceIds.length) {
      const counts = await this.pageRepository
        .createQueryBuilder('page')
        .select('page.spaceId', 'spaceId')
        .addSelect('COUNT(1)', 'pageCount')
        .where('page.spaceId IN (:...spaceIds)', { spaceIds })
        .groupBy('page.spaceId')
        .getRawMany<{ spaceId: string; pageCount: string }>()
      counts.forEach((item) => countMap.set(item.spaceId, Number(item.pageCount)))
    }

    return {
      ...result,
      items: await this.userResolveService.resolveNickName(
        result.items.map((item) => ({
          ...item,
          pageCount: countMap.get(item.spaceId) ?? 0,
        }))
      ),
    }
  }

  /**
   * 添加文档空间
   * @param space 空间信息
   * @returns 空间ID
   */
  async add(space: CreateDocSpaceDto): Promise<string> {
    const spaceId = nanoid()
    await this.spaceRepository.insert({ ...space, spaceId })
    return spaceId
  }

  /**
   * 更新文档空间
   * @param spaceId 空间ID
   * @param space 空间信息
   */
  async update(spaceId: string, space: UpdateDocSpaceDto): Promise<void> {
    await this.getSpaceOrFail(spaceId)
    await this.spaceRepository.update(spaceId, space)
  }

  /**
   * 删除文档空间
   * @param spaceIds 空间ID
   */
  async delete(spaceIds: string[]): Promise<void> {
    await this.spaceRepository.manager.transaction(async (manager) => {
      await manager.delete(DocSpacePage, { spaceId: In(spaceIds) })
      await manager.delete(DocSpaceShare, { spaceId: In(spaceIds) })
      await manager.delete(DocSpace, { spaceId: In(spaceIds) })
    })
  }

  /**
   * 文档空间详情
   * @param spaceId 空间ID
   * @returns 空间详情
   */
  async info(spaceId: string): Promise<DocSpace & UserNickNameFields> {
    const space = await this.getSpaceOrFail(spaceId)
    const [userInfo] = await this.userResolveService.resolveUserInfo(space.updateBy ? [space.updateBy] : [])
    return { ...space, updateByName: userInfo?.nickName || space.updateBy }
  }

  /**
   * 文档空间页面树
   * @param spaceId 空间ID
   * @returns 页面节点
   */
  async pages(spaceId: string): Promise<DocSpacePageNode[]> {
    await this.getSpaceOrFail(spaceId)
    const pages = await this.pageRepository.find({
      select: {
        pageId: true,
        parentId: true,
        pageTitle: true,
        pageSort: true,
        updateBy: true,
        updateTime: true,
      },
      where: { spaceId },
      order: { pageSort: 'ASC', createTime: 'ASC' },
    })
    return this.userResolveService.resolveNickName(pages)
  }

  /**
   * 添加文档空间页面
   * @param page 页面信息
   * @param userName 创建者
   * @returns 页面ID
   */
  async addPage(page: CreateDocSpacePageDto, userName: string): Promise<string> {
    await this.getSpaceOrFail(page.spaceId)
    const parentId = page.parentId || DOC_SPACE_PAGE_ROOT_ID
    await this.checkParent(page.spaceId, parentId)

    const maxSort = await this.pageRepository.maximum('pageSort', {
      spaceId: page.spaceId,
      parentId,
    })
    const pageId = nanoid()
    await this.pageRepository.insert({
      pageId,
      spaceId: page.spaceId,
      parentId,
      pageSort: (maxSort ?? 0) + 1,
      pageTitle: page.pageTitle,
      content: page.content ?? '',
      createBy: userName,
      updateBy: userName,
    })
    return pageId
  }

  /**
   * 更新文档空间页面
   * @param pageId 页面ID
   * @param page 页面信息
   * @param userName 更新者
   */
  async updatePage(pageId: string, page: UpdateDocSpacePageDto, userName: string): Promise<void> {
    await this.getPageOrFail(pageId)
    const data: Partial<DocSpacePage> = {
      pageTitle: page.pageTitle,
      updateBy: userName,
    }

    // 只传标题时保留原正文
    if (page.content !== undefined) {
      data.content = page.content
    }

    await this.pageRepository.update(pageId, data)
  }

  /**
   * 文档空间页面详情
   * @param pageId 页面ID
   * @returns 页面详情
   */
  async pageInfo(pageId: string): Promise<DocSpacePage & UserNickNameFields> {
    const page = await this.getPageOrFail(pageId)
    const [userInfo] = await this.userResolveService.resolveUserInfo(page.updateBy ? [page.updateBy] : [])
    return { ...page, updateByName: userInfo?.nickName || page.updateBy }
  }

  /**
   * 移动文档空间页面
   * @param pageId 页面ID
   * @param page 目标位置
   */
  async movePage(pageId: string, page: MoveDocSpacePageDto): Promise<void> {
    const current = await this.getPageOrFail(pageId)
    await this.checkParent(current.spaceId, page.parentId)

    // 不允许移动到自身或自身的子树下
    let parentId = page.parentId
    while (parentId !== DOC_SPACE_PAGE_ROOT_ID) {
      if (parentId === pageId) {
        throw new ServiceException('不能移动到自身或子页面下')
      }
      const parent = await this.pageRepository.findOneBy({ pageId: parentId })
      if (!parent) {
        throw new ServiceException('目标父页面不存在')
      }
      if (parent.spaceId !== current.spaceId) {
        throw new ServiceException('不能跨空间移动页面')
      }
      parentId = parent.parentId
    }

    await this.pageRepository.update(pageId, {
      parentId: page.parentId,
      pageSort: page.pageSort,
    })
  }

  /**
   * 删除文档空间页面
   * @param pageId 页面ID
   */
  async deletePage(pageId: string): Promise<void> {
    const page = await this.getPageOrFail(pageId)
    const pages = await this.pageRepository.find({
      select: {
        pageId: true,
        parentId: true,
      },
      where: { spaceId: page.spaceId },
    })
    const childrenByParent = new Map<string, string[]>()
    pages.forEach((item) => {
      const children = childrenByParent.get(item.parentId) ?? []
      children.push(item.pageId)
      childrenByParent.set(item.parentId, children)
    })
    const pageIds = new Set([pageId])
    let parentIds = [pageId]

    while (parentIds.length) {
      parentIds = parentIds
        .flatMap((parentId) => childrenByParent.get(parentId) ?? [])
        .filter((childId) => {
          if (pageIds.has(childId)) return false
          pageIds.add(childId)
          return true
        })
    }

    await this.pageRepository.manager.transaction(async (manager) => {
      await manager.delete(DocSpaceShare, { pageId: In([...pageIds]) })
      await manager.delete(DocSpacePage, { pageId: In([...pageIds]) })
    })
  }

  /**
   * 创建文档空间分享
   * @param spaceId 空间ID
   * @param share 分享信息
   * @param userName 创建者
   * @returns 分享记录
   */
  async createShare(spaceId: string, share: CreateDocSpaceShareDto, userName: string): Promise<DocSpaceShare> {
    await this.getSpaceOrFail(spaceId)
    if (share.pageId) {
      const page = await this.pageRepository.findOneBy({ pageId: share.pageId })
      if (!page || page.spaceId !== spaceId) {
        throw new ServiceException('分享页面不存在')
      }
    }

    const shareId = nanoid()
    const shareToken = nanoid(32)
    await this.shareRepository.insert({
      shareId,
      spaceId,
      pageId: share.pageId,
      shareToken,
      accessType: share.accessType,
      status: BaseStatusEnum.NORMAL,
      createBy: userName,
      updateBy: userName,
    })
    return this.shareRepository.findOneBy({ shareId })
  }

  /**
   * 文档空间分享列表
   * @param spaceId 空间ID
   * @returns 分享列表
   */
  async listShares(spaceId: string): Promise<DocSpaceShare[]> {
    await this.getSpaceOrFail(spaceId)
    return this.shareRepository.find({
      where: { spaceId },
      order: { createTime: 'DESC' },
    })
  }

  /**
   * 更新文档空间分享状态
   * @param shareId 分享ID
   * @param status 分享状态
   */
  async updateShareStatus(shareId: string, status: BaseStatusEnum): Promise<void> {
    const share = await this.shareRepository.findOneBy({ shareId })
    if (!share) {
      throw new ServiceException('分享不存在')
    }
    await this.shareRepository.update(shareId, { status })
  }

  /**
   * 解析分享链接
   * @param shareToken 分享标识
   * @param request 请求对象
   * @returns 分享元信息
   */
  async resolveShare(shareToken: string, request: Request): Promise<DocSpaceShareMeta> {
    const share = await this.getShareOrFail(shareToken)
    await this.checkShareAccess(share, request)
    const space = await this.getSpaceOrFail(share.spaceId)

    if (share.pageId) {
      const page = await this.pageRepository.findOneBy({ pageId: share.pageId })
      if (!page || page.spaceId !== space.spaceId) {
        throw new ServiceException('分享页面不存在')
      }
      return {
        spaceId: space.spaceId,
        spaceTitle: space.spaceTitle,
        spaceDesc: space.spaceDesc,
        accessType: share.accessType,
        scope: 'page',
        pageId: share.pageId,
        pages: [],
      }
    }

    return {
      spaceId: space.spaceId,
      spaceTitle: space.spaceTitle,
      spaceDesc: space.spaceDesc,
      accessType: share.accessType,
      scope: 'space',
      pages: await this.pages(space.spaceId),
    }
  }

  /**
   * 分享页面详情
   * @param shareToken 分享标识
   * @param pageId 页面ID
   * @param request 请求对象
   * @returns 页面详情
   */
  async resolveSharePage(
    shareToken: string,
    pageId: string,
    request: Request
  ): Promise<DocSpacePage & UserNickNameFields> {
    const share = await this.getShareOrFail(shareToken)
    await this.checkShareAccess(share, request)

    // 单页分享只允许读取该页
    if (share.pageId && share.pageId !== pageId) {
      throw new ServiceException('分享页面不存在')
    }

    const page = await this.getPageOrFail(pageId)
    if (page.spaceId !== share.spaceId) {
      throw new ServiceException('分享页面不存在')
    }

    const [userInfo] = await this.userResolveService.resolveUserInfo(page.updateBy ? [page.updateBy] : [])
    return { ...page, updateByName: userInfo?.nickName || page.updateBy }
  }

  /**
   * 获取文档空间
   * @param spaceId 空间ID
   * @returns 空间详情
   */
  private async getSpaceOrFail(spaceId: string): Promise<DocSpace> {
    const space = await this.spaceRepository.findOneBy({ spaceId })
    if (!space) {
      throw new ServiceException('文档空间不存在')
    }
    return space
  }

  /**
   * 获取文档空间页面
   * @param pageId 页面ID
   * @returns 页面详情
   */
  private async getPageOrFail(pageId: string): Promise<DocSpacePage> {
    const page = await this.pageRepository.findOneBy({ pageId })
    if (!page) {
      throw new ServiceException('页面不存在')
    }
    return page
  }

  /**
   * 校验父页面归属
   * @param spaceId 空间ID
   * @param parentId 父页面ID
   */
  private async checkParent(spaceId: string, parentId: string): Promise<void> {
    if (parentId === DOC_SPACE_PAGE_ROOT_ID) return
    const parent = await this.pageRepository.findOneBy({ pageId: parentId })
    if (!parent) {
      throw new ServiceException('父页面不存在')
    }
    if (parent.spaceId !== spaceId) {
      throw new ServiceException('不能跨空间建立页面')
    }
  }

  /**
   * 获取分享并校验状态
   * @param shareToken 分享标识
   * @returns 分享记录
   */
  private async getShareOrFail(shareToken: string): Promise<DocSpaceShare> {
    const share = await this.shareRepository.findOneBy({ shareToken })
    if (!share || share.status !== BaseStatusEnum.NORMAL) {
      throw new ServiceException('分享链接已失效')
    }
    return share
  }

  /**
   * 校验分享访问权限
   * @param share 分享记录
   * @param request 请求对象
   */
  private async checkShareAccess(share: DocSpaceShare, request: Request): Promise<void> {
    if (share.accessType !== DocSpaceShareAccessEnum.LOGIN) return

    const token = this.tokenService.getToken(request)
    const loginUser = token ? await this.tokenService.getLoginUser(token) : null
    if (!loginUser) {
      throw new ServiceException('请先登录后查看', 401)
    }
  }
}
