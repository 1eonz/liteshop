/** 概览和履约列表共用订单摘要。列表不展示品名、地址、电话或支付流水。 */
import type { OrderSummary } from '@liteshop/shared-types'
import { common } from '../../i18n/common'
import { orderName, paymentName } from '../../i18n/status'
import { formatPrice, formatTime } from '../../utils/format'
import Button from '../../components/Button'
import Table from '../../components/Table'
import { orderCopy as copy } from './copy'

/** compact 用于待发货队列，状态已由该队列限定。 */
interface OrderTableProps {
  orders: OrderSummary[]
  compact?: boolean
  onOpen: (orderId: string) => void
}

/** 进入详情后再加载完整订单，列表页不推断实际发货资格。 */
export default function OrderTable({ orders, compact, onOpen }: OrderTableProps) {
  return (
    <Table actionColumn label={copy.list}>
      <thead><tr>
        <th>{copy.orderNo}</th>
        {!compact && <><th>{copy.state}</th><th>{copy.payment}</th><th className="number">{copy.count}</th></>}
        <th className="number">{copy.amount}</th><th className="number">{common.action}</th>
      </tr></thead>
      <tbody>{orders.map(order => (
        <tr key={order.id}>
          <td><strong className="numeric">{order.orderNo}</strong><p className="muted">{formatTime(order.createdAt)}</p></td>
          {!compact && <>
            <td><span className="badge" data-tone={order.status === 'PAID' ? undefined : 'quiet'}>
              {orderName[order.status]}
            </span></td>
            <td>{paymentName[order.paymentStatus]}</td>
            <td className="number">{order.itemCount}</td>
          </>}
          <td className="number amount">{formatPrice(order.totalCents)}</td>
          <td className="number"><Button variant="text" onClick={() => onOpen(order.id)}>{copy.open}</Button></td>
        </tr>
      ))}</tbody>
    </Table>
  )
}
