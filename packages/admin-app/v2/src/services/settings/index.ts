/** 经营许可只读，门店独立开关必须携带读取时的修订号。 */
import type { StoreSettings } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const settingsService = {
  /** 读取核准范围、当前经营状态及公示资料。 */
  get: () => request('getSettings', {}),
  /** 写入前不自行增加版本，冲突由页面重新读取后交给运营人员确认。 */
  update: (body: StoreSettings, id: string) =>
    request('updateSettings', { body, header: writeHeader(id) }),
}
