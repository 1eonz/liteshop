/** 原订单的资金、商品、批号和分组快照。仅经发货入口复核后才展示完整地址。 */
import type { AdminOrderResponse } from '@liteshop/shared-types'
import Notice from '../../components/Notice'
import { common } from '../../i18n/common'
import { departmentName, orderName, paymentName, shippingName } from '../../i18n/status'
import { formatPrice, formatTime } from '../../utils/format'
import { mayShip, needsShippingCheck } from './shipping'
import { orderCopy as copy } from './copy'

/** hideAddress 在发货结果复核期间遮蔽旧快照中的收件资料。 */
interface OrderDetailsProps {
  order: AdminOrderResponse
  hideAddress: boolean
}

/** 先报告阻断原因，再列包裹与价格，不通过已付款推导库存可以放行。 */
export default function OrderDetails({ order, hideAddress }: OrderDetailsProps) {
  const address = !hideAddress && mayShip(order) ? order.deliveryAddress : null

  return (
    <>
      <div className="spread">
        <div>
          <strong>{order.orderNo}</strong>
          <p className="muted">{formatTime(order.createdAt)}</p>
        </div>
        <span className="badge">{orderName[order.status]}</span>
      </div>
      <dl className="facts">
        <dt>{copy.original}</dt><dd className="select-all">{order.id}</dd>
        <dt>{copy.payment}</dt><dd>{paymentName[order.paymentStatus]}</dd>
        <dt>{copy.logistics}</dt><dd>{shippingName[order.shippingSync]}</dd>
      </dl>
      {order.holdReason && <Notice tone="risk">{copy.hold} · {order.holdReason}</Notice>}
      {!hideAddress && !order.holdReason && order.status === 'PAID' && !mayShip(order) && <Notice>{copy.blocked}</Notice>}
      {needsShippingCheck(order) && <Notice tone="risk">{copy.review}</Notice>}
      <section className="section stack">
        <h3>{copy.groups}</h3>
        {order.groups.map((group, index) => {
          const sent = order.shipments.find(value => value.department === group.department)
          return (
            <div key={group.department} className="order-package">
              <div className="spread">
                <strong>{copy.packIndex(index)} · {departmentName[group.department]}</strong>
                <span className="muted amount">{copy.fee(formatPrice(group.freightCents))}</span>
              </div>
              <p className="muted">{group.packaging}</p>
              {group.items.map(item => (
                <div className="spread" key={item.skuId}>
                  <span>{item.title} · {item.skuLabel}{copy.each(item.quantity)}</span>
                  <span className="amount">{formatPrice(item.priceCents * item.quantity)}</span>
                </div>
              ))}
              {sent && <p className="accent numeric">{sent.carrier} · {sent.trackingNo}</p>}
            </div>
          )
        })}
        <dl className="facts">
          <dt>{copy.batch}</dt><dd>{order.batchNumbers.join('、') || common.noValue}</dd>
          <dt>{copy.goods}</dt><dd className="number">{formatPrice(order.subtotalCents)}</dd>
          <dt>{copy.freight}</dt><dd className="number">{formatPrice(order.freightCents)}</dd>
          <dt>{copy.amount}</dt><dd className="number"><strong>{formatPrice(order.totalCents)}</strong></dd>
        </dl>
      </section>
      {address && (
        <section className="section">
          <h3>{copy.address}</h3>
          <p className="hint">{copy.guard}</p>
          <p>{address.name} · {address.phone}</p>
          <p>{address.province}{address.city}{address.district}{address.detail}</p>
        </section>
      )}
    </>
  )
}
