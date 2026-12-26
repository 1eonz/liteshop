/** 本店履约的查询、一次出库和平台同步核对是三个独立操作。 */
import type { ApiRequest, ShipmentCreate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const orderService = {
  /** 读取脱敏摘要，按服务端支持的订单状态筛选。 */
  list: (query: ApiRequest<'listAdminOrders'>['query']) => request('listAdminOrders', { query }),

  /** 只在运营人员主动打开订单或工单时加载，详情可能含履约地址。 */
  get: (orderId: string) => request('getAdminOrder', { path: { orderId } }),

  /** 仅一次性提交全部履约组，最终资格由后端复核。 */
  ship({ orderId, body }: { orderId: string, body: ShipmentCreate }, id: string) {
    return request('shipOrder', { path: { orderId }, body, header: writeHeader(id) })
  },

  /** 只补核平台物流，不再次写入包裹和库存。 */
  check: (orderId: string, id: string) =>
    request('checkShipping', { path: { orderId }, header: writeHeader(id) }),
}
