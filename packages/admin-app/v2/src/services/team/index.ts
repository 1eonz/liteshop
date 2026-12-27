/** 团队维护只针对当前门店；新建和修改分开构造请求，避免把密码或账号带入无关字段。 */
import type { ApiRequest, StaffCreate, StaffUpdate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

/** 新建无资源号，修改必须携带已有版本且不可更换账号。 */
type StaffWrite = { staffId: string, body: StaffUpdate } | { body: StaffCreate }

export const teamService = {
  /** 全部成员含店主，按接口分页。 */
  list: (query: ApiRequest<'listStaff'>['query']) => request('listStaff', { query }),
  /** 重试保留请求号，修改成功由服务端同时注销该员工会话。 */
  save(input: StaffWrite, id: string) {
    const header = writeHeader(id)
    if ('staffId' in input) {
      return request('updateStaff', { path: { staffId: input.staffId }, body: input.body, header })
    }
    return request('createStaff', { body: input.body, header })
  },
}
