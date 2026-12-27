/** 经营开关和许可分开维护，门店独立开关必须携带读取时的修订号。 */
import type { StoreSettings, StoreProfileUpdate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const settingsService = {
  /** 证据和分项许可仅在店主主动打开档案时读取。 */
  profile: () => request('getStoreProfile', {}),
  /** 档案更新将撤回经营开关及旧声明，不能与开关保存合并。 */
  saveProfile: (body: StoreProfileUpdate, id: string) =>
    request('updateStoreProfile', { body, header: writeHeader(id) }),
  /** 读取核准范围、当前经营状态及公示资料。 */
  get: () => request('getSettings', {}),
  /** 写入前不自行增加版本，冲突由页面重新读取后交给运营人员确认。 */
  update: (body: StoreSettings, id: string) =>
    request('updateSettings', { body, header: writeHeader(id) }),
}
