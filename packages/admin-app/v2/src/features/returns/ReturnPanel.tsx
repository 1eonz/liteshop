/** 仓配从原单的退回引用进入验收。无需查工单正文，也不能用签收或退款状态猜测已收实物。 */
import { useState } from 'react'
import type { AdminOrderResponse } from '@liteshop/shared-types'
import Button from '../../components/Button'
import { ticketName } from '../../i18n/status'
import { formatPrice } from '../../utils/format'
import { returnCopy as copy } from './copy'
import InspectionDialog from './InspectionDialog'
import Receipt from './Receipt'

/** 刷新期间不能从旧引用发起新的验收。 */
interface ReturnPanelProps {
  order: AdminOrderResponse
  syncing: boolean
  onSaved: () => void
}

/** 同一原单可分次验收，以所选工单的申请和实收为准。 */
export default function ReturnPanel({ order, syncing, onSaved }: ReturnPanelProps) {
  const [selected, setSelected] = useState('')
  const tickets = order.tickets.filter(ticket => ticket.kind === 'REFUND' && ticket.returnRequested && ticket.orderId === order.id)
  const delivered = order.status === 'SHIPPED' || order.status === 'COMPLETED'
  const active = tickets.find(ticket => ticket.id === selected && ticket.status === 'OPEN'
    && !ticket.inspection && !ticket.refundVerified && order.paymentStatus === 'SUCCESS')
  if (!tickets.length || !delivered) return null
  return (
    <section className="section stack">
      <h3>{tickets.some(ticket => ticket.returnQuantity) ? copy.partial : copy.title}</h3>
      {tickets.map(ticket => <div className="stack" key={ticket.id}>
        <div className="spread">
          <p>{copy.ticket} {ticket.id} · {ticketName[ticket.status]}</p>
          {!ticket.inspection && !ticket.refundVerified && ticket.status === 'OPEN' && order.paymentStatus === 'SUCCESS' &&
            <Button disabled={syncing} onClick={() => setSelected(ticket.id)}>{copy.inspect}</Button>}
        </div>
        {!!ticket.returnQuantity && <strong>{copy.requested(ticket.returnQuantity)}</strong>}
        {ticket.refundCents !== undefined && <p>
          {ticket.refundVerified ? copy.verified : copy.requestedAmount} · {formatPrice(ticket.refundCents)}
        </p>}
        {ticket.inspection && <Receipt receipt={ticket.inspection} />}
      </div>)}
      {active && <InspectionDialog key={active.id} order={order} ticket={active} onClose={() => setSelected('')}
        onSaved={() => { setSelected(''); onSaved() }} />}
    </section>
  )
}
