/** 退回实物登记，逐一核对原出库批次。全部数量一致时才可生成最终收货凭证。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AdminOrderResponse, TicketResponse } from '@liteshop/shared-types'
import Dialog from '../../components/Dialog'
import FormActions from '../../components/FormActions'
import Notice from '../../components/Notice'
import useDebounceAction from '../../hooks/useDebounceAction'
import { orderService } from '../../services/orders'
import { fieldValue } from '../../utils/form'
import { returnCopy as copy } from './copy'
import { originalLots, inspectionItems } from './inspection'
import LotEditor from './LotEditor'

/** 原单已通过岗位、工单及状态校验。实收成功后由父层重读原单。 */
interface InspectionDialogProps {
  order: AdminOrderResponse
  ticket: TicketResponse
  onClose: () => void
  onSaved: () => void
}

/** 严格按工单的原出库分配验收，缺少出库依据时不接受整单放行。 */
export default function InspectionDialog({ order, ticket, onClose, onSaved }: InspectionDialogProps) {
  const [counts, setCounts] = useState(() => originalLots(order, ticket))
  const requested = ticket.returnQuantity ?? 0
  const received = counts.flatMap(item => item.rows).reduce((sum, row) => sum + (row.quantity || 0), 0)
  const [invalid, setInvalid] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const save = useDebounceAction({ perform: orderService.inspect, onSuccess: onSaved })

  /** 合并相同实物处理组合，保留隔离与复入的区别。原内容重试沿用同一回执。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const evidence = fieldValue(new FormData(event.currentTarget), 'evidence')
    const items = inspectionItems(counts, ticket)
    if (!evidence || !confirmed || !items) return setInvalid(true)
    setInvalid(false)
    save.run({ ticketId: ticket.id, body: { items, evidence } })
  }

  return (
    <Dialog title={copy.inspect} wide locked={save.pending} onClose={onClose}>
      <strong>{order.orderNo}</strong>
      {requested > 0 && <p aria-live="polite">{copy.requested(requested)} · {copy.received} {received}</p>}
      <p>{copy.hint}</p>
      {counts.length ? <form className="stack" onSubmit={submit} autoComplete="off">
        <fieldset className="stack" disabled={save.pending}>
          {counts.map((item, index) => <LotEditor key={index} value={item} requested={requested} onChange={rows => {
            setConfirmed(false)
            setInvalid(false)
            setCounts(counts.map((value, i) => index === i ? { ...value, rows } : value))
          }} />)}
          <label className="field">{copy.evidence}<input name="evidence" maxLength={120} required /></label>
          <label className="check-line"><input type="checkbox" checked={confirmed} required
            onChange={event => setConfirmed(event.target.checked)} />{requested ? copy.confirmPartial : copy.confirm}</label>
        </fieldset>
        <FormActions action={save} label={copy.submit} warning={invalid ? copy.invalid : ''}
          blocked={!confirmed || (requested > 0 && requested !== received)} />
      </form> : <Notice tone="risk">{copy.invalid}</Notice>}
    </Dialog>
  )
}
