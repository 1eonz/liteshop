/** 仓配从原单的退回引用进入验收。无需查工单正文，也不能用签收或退款状态猜测已收实物。 */
import { useState } from 'react'
import type { AdminOrderResponse } from '@liteshop/shared-types'
import Button from '../../components/Button'
import { ticketName } from '../../i18n/status'
import { returnCopy as copy } from './copy'
import InspectionDialog from './InspectionDialog'
import Receipt from './Receipt'

/** 刷新期间不能从旧引用发起新的验收。 */
interface ReturnPanelProps {
  order: AdminOrderResponse
  syncing: boolean
  onSaved: () => void
}

/** 只允许成功支付且仍在等待处理的已发货、已完成整退受理。 */
export default function ReturnPanel({ order, syncing, onSaved }: ReturnPanelProps) {
  const [selected, setSelected] = useState('')
  const tickets = order.tickets.filter(ticket => ticket.kind === 'REFUND' && ticket.returnRequested && ticket.orderId === order.id)
  const delivered = order.status === 'SHIPPED' || order.status === 'COMPLETED'
  if (!tickets.length || !delivered) return null
  return (
    <section className="section stack">
      <h3>{copy.title}</h3>
      {tickets.map(ticket => <div className="stack" key={ticket.id}>
        <div className="spread">
          <p>{copy.ticket} {ticket.id} · {ticketName[ticket.status]}</p>
          {!ticket.inspection && ticket.status === 'OPEN' && order.paymentStatus === 'SUCCESS' &&
            <Button disabled={syncing} onClick={() => setSelected(ticket.id)}>{copy.inspect}</Button>}
        </div>
        {ticket.inspection && <Receipt receipt={ticket.inspection} />}
      </div>)}
      {selected && <InspectionDialog order={order} ticketId={selected} onClose={() => setSelected('')}
        onSaved={() => { setSelected(''); onSaved() }} />}
    </section>
  )
}
