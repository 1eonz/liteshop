/** 订单详情顶部的履约进度，资金、真实包裹和平台回执分别取自原单。 */
import type { AdminOrderResponse } from '@liteshop/shared-types'
import Notice from '../../components/Notice'
import { paymentName, shippingName } from '../../i18n/status'
import { orderCopy as copy } from './copy'
import { mayShip, needsShippingCheck } from './shipping'

/** 更换岗位或复查期间不在旧快照上引导发货。 */
interface OrderProgressProps {
  order: AdminOrderResponse
  showShippingAction: boolean
}

/** 付款未核实、退款、暂停等状态不能单凭订单标签推断，优先展示原单的暂停依据。 */
export default function OrderProgress({ order, showShippingAction }: OrderProgressProps) {
  const awaitingShipment = showShippingAction && !order.holdReason && order.status === 'PAID'
  return (
    <>
      <dl className="order-progress">
        <div><dt>{copy.payment}</dt><dd>{paymentName[order.paymentStatus]}</dd></div>
        <div><dt>{copy.dispatched}</dt><dd>{copy.packCount(order.shipments.length, order.groups.length)}</dd></div>
        <div><dt>{copy.logistics}</dt><dd>{shippingName[order.shippingSync]}</dd></div>
      </dl>
      {order.holdReason && <Notice tone="risk">{copy.hold} · {order.holdReason}</Notice>}
      {awaitingShipment && <Notice>{mayShip(order) ? copy.ready : copy.blocked}</Notice>}
      {needsShippingCheck(order) && <Notice tone="risk">{copy.review}</Notice>}
    </>
  )
}
