/** 运单预检与后端 core/logistics.py 使用相同的快递别名，实际出库由后端再次核验。 */
import type { AdminOrderResponse, Shipment } from '@liteshop/shared-types'
import { common } from '../../i18n/common.ts'
import { RequestError } from '../../services/http/protocol.ts'

// 仅用于判重。提交时保留录入名称和单号的原始大小写与前导零。
const aliases = new Map<string, string>([
  ['顺丰速运', 'SF'], ['顺丰快递', 'SF'], ['顺丰', 'SF'],
  ['中通快递', 'ZTO'], ['中通', 'ZTO'],
  ['圆通速递', 'YTO'], ['圆通快递', 'YTO'], ['圆通', 'YTO'],
  ['申通快递', 'STO'], ['申通', 'STO'], ['韵达快递', 'YD'], ['韵达', 'YD'],
  ['京东物流', 'JD'], ['京东快递', 'JD'], ['京东', 'JD'],
  ['极兔速递', 'JTSD'], ['极兔快递', 'JTSD'], ['极兔', 'JTSD'],
  ['邮政特快专递', 'EMS'], ['中国邮政EMS', 'EMS'],
])

/** 清理扫描枪附带的空白，保留原始运单中的字符顺序。 */
export function compact(value: string) {
  return value.replace(/\s+/gu, '')
}

/** 公司名与运单号联合判重，不把不同公司的相同编号误判为同一包裹。 */
export function shipmentProblem(shipments: Shipment[]) {
  const keys = new Set<string>()
  if (!shipments.length) return 'invalid'
  for (const shipment of shipments) {
    const name = compact(shipment.carrier).toUpperCase()
    const tracking = compact(shipment.trackingNo).toUpperCase()
    if (!name || !tracking || name.length > 40 || tracking.length > 64) return 'invalid'
    const key = JSON.stringify([aliases.get(name) ?? name, tracking])
    if (keys.has(key)) return 'duplicate'
    keys.add(key)
  }
}

/** 只给可发货且原单完整的操作显示地址；矛盾数据也保守地关闭入口。 */
export function mayShip(order: Pick<AdminOrderResponse,
  'canShip' | 'status' | 'paymentStatus' | 'deliveryAddress' | 'holdReason' | 'shipments' | 'groups'>) {
  return order.canShip && order.status === 'PAID' && order.paymentStatus === 'SUCCESS'
    && Boolean(order.deliveryAddress) && !order.holdReason && !order.shipments.length && order.groups.length > 0
}

/** 仅已出库且同步待核对的订单可补查物流，不能再次发货。 */
export function needsShippingCheck(order: Pick<AdminOrderResponse, 'status' | 'shippingSync'>) {
  return order.status === 'SHIPPED' && (order.shippingSync === 'PENDING' || order.shippingSync === 'FAILED')
}

/** 写入查询缓存前核实原单。工单、未获发货权限和不可发货的详情均不保留收件资料。 */
export function scopedOrder(orderId: string, order: AdminOrderResponse, allowShipping = false) {
  if (order.id !== orderId) throw new RequestError(common.invalid)
  if (allowShipping && mayShip(order)) return order
  return { ...order, canShip: false, deliveryAddress: null, receiverSummary: '' }
}
