import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'
import { SysUser } from './entities/sys-user.entity.js'

type UserNameRecord = {
  createBy?: string
  updateBy?: string
}

export type UserNickNameFields = {
  createByName?: string
  updateByName?: string
}

type UserNameRecordWithNickName<T extends UserNameRecord> = T & UserNickNameFields

/**
 * 用户解析
 */
@Injectable()
export class UserResolveService {
  constructor(
    @InjectRepository(SysUser)
    private userRepository: Repository<SysUser>
  ) {}

  /**
   * 批量查询用户信息
   * @param userNames 用户账号
   * @returns 用户ID、账号和昵称
   */
  async resolveUserInfo(userNames: string[]): Promise<Pick<SysUser, 'userId' | 'userName' | 'nickName'>[]> {
    const uniqueUserNames = [...new Set(userNames.filter(Boolean))]
    if (!uniqueUserNames.length) return []

    return this.userRepository.find({
      select: { userId: true, userName: true, nickName: true },
      where: { userName: In(uniqueUserNames) },
    })
  }

  /**
   * 批量补充记录中的创建者和更新者昵称
   * @param records 业务记录
   * @returns 补充昵称后的记录
   */
  async resolveNickName<T extends UserNameRecord>(records: T[]): Promise<UserNameRecordWithNickName<T>[]> {
    const userNames = [
      ...new Set(
        records
          .flatMap((record) => [record.createBy, record.updateBy])
          .filter((userName): userName is string => !!userName)
      ),
    ]
    const users = await this.resolveUserInfo(userNames)
    const nickNameMap = new Map(users.map((user) => [user.userName, user.nickName]))
    records.forEach((record) => {
      Object.assign(record, {
        createByName: record.createBy ? nickNameMap.get(record.createBy) || record.createBy : undefined,
        updateByName: record.updateBy ? nickNameMap.get(record.updateBy) || record.updateBy : undefined,
      })
    })
    return records as UserNameRecordWithNickName<T>[]
  }
}
