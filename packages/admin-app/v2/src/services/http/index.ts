/** 新版后台唯一的 HTTP 入口，路由、方法、请求形状与应答由 v2 契约生成。 */
import axios from 'axios'
import { API_BASE, routes } from '@liteshop/shared-types'
import type { ApiData, ApiError, ApiRequest, ClientOperation, Envelope } from '@liteshop/shared-types'
import { useSession } from '../../features/session/state'
import type { Operator } from '../../features/session/state'
import { common } from '../../i18n/common'
import { publicError, RequestError, resolvePath, unpack } from './protocol'

// 端口只指向本机独立服务。禁止使用存量 Vite 代理、Cookie 或可从地址栏覆盖的来源。
const transport = axios.create({
  baseURL: 'http://127.0.0.1:8110' + API_BASE,
  timeout: 15_000,
  withCredentials: false,
  validateStatus: () => true,
})

/** 注销单独携带刚离开的身份，不能从当前状态读取下一家门店的凭据。 */
export function request<K extends ClientOperation>(
  operation: K,
  options: ApiRequest<NoInfer<K>>,
  departing?: Operator,
): Promise<ApiData<K>> {
  const { method, path, bearer } = routes[operation]
  const owner = departing ?? useSession.getState().operator
  if (bearer && (!owner || owner.session.role !== 'ADMIN')) {
    return Promise.reject(new RequestError(common.session.expired, 401))
  }
  const headers = { ...options.header }
  const auth = bearer && owner ? {
    'X-Shop-Code': owner.shop,
    Authorization: 'Bearer ' + owner.session.accessToken,
  } : {}
  const write = method !== 'GET'

  return transport.request<Envelope<ApiData<K>> | ApiError>({
    method,
    url: resolvePath(path, options.path),
    headers: { ...headers, ...auth },
    params: options.query,
    data: options.body,
    signal: departing ? undefined : owner?.controller.signal,
  }).then(({ status, data }) => {
    if (status === 401 && bearer && owner && !departing) {
      useSession.getState().leave(owner, 'expired')
    }
    if (status !== 200) {
      throw publicError(status, data as ApiError, write)
    }
    if (owner && !departing && useSession.getState().operator !== owner) {
      throw new RequestError(common.session.expired, 401)
    }
    return unpack(data as Envelope<ApiData<K>>)
  }, () => {
    throw publicError(0, null, write)
  })
}

/** 写意图标识只经请求头传输，读取与写入的公共店铺头在上方统一附加。 */
export function writeHeader(requestId: string) {
  return { 'X-Request-Id': requestId }
}
