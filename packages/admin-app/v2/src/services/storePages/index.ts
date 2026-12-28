/** 按当前门店读取装修方案。传输层负责本店身份、取消与失败信封，布局按包内白名单整页核对。 */
import type { StorePagesUpdate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'
import { checkStorePages } from './validation'

export const storePagesService = {
  /** 进入装修和主动重载时读取本店整体版本，不缓存到浏览器持久存储。 */
  read: () => request('getStorePages', {}).then(checkStorePages),
  /** 修改与发布均返回本店最新快照。重试使用原请求标识，调用方核对结果是否已经跨版本。 */
  update: (body: StorePagesUpdate, id: string) =>
    request('updateStorePages', { body, header: writeHeader(id) }).then(checkStorePages),
}
