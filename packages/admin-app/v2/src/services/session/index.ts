/** 门店登录与注销的契约封装。登录口令由当前表单临时提供。 */
import type { AdminSessionCreate } from '@liteshop/shared-types'
import type { Operator, ShopCode } from '../../features/session/state'
import { common } from '../../i18n/common'
import { request, writeHeader } from '../http'
import { RequestError } from '../http/protocol'

export const sessionService = {
  /** 拒绝买家会话及过期会话，成功后才创建本次运营身份。 */
  login(input: { shop: ShopCode, credentials: AdminSessionCreate }, id: string): Promise<Operator> {
    const { shop, credentials } = input
    return request('adminLogin', {
      header: { ...writeHeader(id), 'X-Shop-Code': shop }, body: credentials,
    }).then(session => {
      if (session.role !== 'ADMIN' || !session.accessToken || !(Date.parse(session.expiresAt) > Date.now())) {
        throw new RequestError(common.session.role, 403)
      }
      return { shop, username: credentials.username, session, controller: new AbortController() }
    }, error => {
      if (error instanceof RequestError && error.status === 401) {
        throw new RequestError(common.session.invalid, 401)
      }
      throw error
    })
  },

  /** 仅注销传入的旧身份，在本地清场后仍能通知服务端撤销该令牌。 */
  logout(owner: Operator, id: string) {
    return request('logout', { header: writeHeader(id) }, owner)
  },
}
