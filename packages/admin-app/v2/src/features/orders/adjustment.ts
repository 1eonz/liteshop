/** 原单变更条件和字段白名单。付款尝试、渠道和跨省校验仍以服务端为准。 */
import type { AdminOrderResponse, OrderChange, OrderLine } from '@liteshop/shared-types'
import { fieldValue } from '../../utils/form.ts'

/** 仅提交当前状态可见的动作，订单历史版本不支持变更。 */
export function changeOptions(
  order: Pick<AdminOrderResponse, 'status' | 'revision' | 'paymentStatus' | 'expiresAt' | 'holdReason' | 'shipments'>,
  now = Date.now(),
) {
  const actions: OrderChange['action'][] = []
  if (!order.revision) return actions
  actions.push('NOTE')
  if (order.shipments.length) return actions
  const pending = order.status === 'PENDING_PAYMENT' && order.paymentStatus === 'UNPAID'
  if (pending || order.status === 'PAID' && order.paymentStatus === 'SUCCESS') actions.push('ADDRESS')
  if (pending && Date.parse(order.expiresAt) > now && !order.holdReason) actions.push('PRICE')
  if (pending) actions.push('CANCEL')
  return actions
}

/** 降价必须使用原单的唯一规格，单位为整数分，降价后金额仍大于零。 */
export function reducedTotal(total: number, item: OrderLine | undefined, cents: number) {
  if (!item || !Number.isInteger(cents) || cents < 1 || cents >= item.priceCents) return undefined
  const next = total - (item.priceCents - cents) * item.quantity
  return next > 0 ? next : undefined
}

/** 严禁把隐藏的地址或修改过的旧价带入其他动作。 */
export function orderPatch(
  order: AdminOrderResponse, action: OrderChange['action'], form: FormData, line?: OrderLine,
): OrderChange | undefined {
  const reason = fieldValue(form, 'reason')
  if (!reason || !order.revision || !changeOptions(order).includes(action)) return
  const common = { revision: order.revision, action, reason }
  if (action === 'ADDRESS') return { ...common, address: {
    name: fieldValue(form, 'name'), phone: fieldValue(form, 'phone'), province: fieldValue(form, 'province'),
    city: fieldValue(form, 'city'), district: fieldValue(form, 'district'), detail: fieldValue(form, 'detail'),
  } }
  if (action === 'PRICE') {
    const priceCents = Number(form.get('priceCents'))
    if (!line || !reducedTotal(order.totalCents, line, priceCents)) return
    return { ...common, skuId: line.skuId, priceCents }
  }
  return common
}
