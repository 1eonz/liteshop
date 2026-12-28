/** 咨询和投诉可直接答复，退款按本次申请的范围二次确认原路退。 */
import { useState } from 'react'
import type { AdminOrderResponse, TicketResponse, TicketUpdate } from '@liteshop/shared-types'
import Button from '../../components/Button'
import Dialog from '../../components/Dialog'
import Notice from '../../components/Notice'
import useDebounceAction from '../../hooks/useDebounceAction'
import { common } from '../../i18n/common'
import { ticketService } from '../../services/tickets'
import { formatPrice } from '../../utils/format'
import { ticketCopy as copy } from './copy'
import { usePermission } from '../session/access'
import { ticketPolicy, ticketResult } from './policy'

/** 提交后父组件必须重新读取工单与原单，避免把已回复解释成已退款。 */
interface ReplyFormProps {
  ticket: TicketResponse
  order: AdminOrderResponse
  syncing: boolean
  onRecheck: (error?: Error) => void
  onLock: (locked: boolean) => void
}

/** 答复草稿只在当前工单内存中保留，关闭或切店即清空。 */
export default function ReplyForm(props: ReplyFormProps) {
  const { ticket, order, syncing, onRecheck, onLock } = props
  const [text, setText] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const policy = ticketPolicy(ticket, order)
  const allowed = usePermission('REFUND')
  const service = usePermission('SERVICE')
  const canRefund = allowed && policy.canRefund
  const partial = !!ticket.returnQuantity
  const action = useDebounceAction({
    perform: ticketService.reply,
    onSuccess: () => finish(),
    onError: finish,
  })
  const disabled = action.disabled || syncing

  /** 先关闭二次确认，再由父级复核原订单与最新答复。 */
  function finish(error?: Error) {
    setConfirming(false)
    onLock(false)
    onRecheck(error)
  }

  /** 退款预览不能直接写入。确认时复用相同的答复并重新核对当前资格。 */
  function submit(kind: TicketUpdate['action']) {
    if (!service || !policy.editable || disabled || (kind === 'REJECT' && !policy.canReject)) return
    const reply = text.trim()
    if (!reply || reply.length > 300) {
      setInvalid(true)
      return
    }
    if (kind === 'REFUND') {
      if (!canRefund) return
      if (!confirming) {
        setConfirming(true)
        return
      }
    }
    if (kind === 'RESOLVE' && !policy.canReply) return
    onLock(true)
    action.run({ ticketId: ticket.id, body: { action: kind, reply } })
  }

  if (policy.pending) return <Notice>{copy.pending}</Notice>
  const result = ticketResult(ticket, order.paymentStatus)
  if (result) return <Notice tone={result === 'refundReview' ? 'risk' : 'info'}>{copy[result]}</Notice>
  if (!service || !policy.editable) return null
  if (!policy.canReject && !canRefund) return <Notice>{allowed ? copy.inspected : copy.finance}</Notice>

  return (
    <div className="section stack">
      {canRefund && <Notice>{copy.refundReady}</Notice>}
      {!policy.canReply && !canRefund && <Notice tone="risk">{allowed ? copy.blocked : copy.finance}</Notice>}
      <label className="field">
        <strong>{copy.reply}</strong>
        <span id="reply-hint" className="hint">{copy.hint}</span>
        <textarea maxLength={300} required disabled={action.pending || syncing} autoComplete="off"
          value={text} placeholder={copy.placeholder} aria-invalid={invalid}
          aria-describedby={invalid ? 'reply-hint reply-error' : 'reply-hint'}
          onChange={event => {
            setText(event.target.value)
            setInvalid(false)
          }} />
      </label>
      {invalid && <Notice tone="risk"><span id="reply-error">{copy.missing}</span></Notice>}
      <div className="actions">
        {policy.canReject && <Button disabled={disabled} onClick={() => submit('REJECT')}>{copy.reject}</Button>}
        {policy.canReply && (
          <Button disabled={disabled} variant="primary" onClick={() => submit('RESOLVE')}>{copy.resolve}</Button>
        )}
        {canRefund && (
          <Button disabled={disabled} variant="outline-danger" onClick={() => submit('REFUND')}>
            {partial ? copy.partialRefund : copy.refund}
          </Button>
        )}
      </div>
      {confirming && canRefund && (
        <Dialog title={partial ? copy.partialReview : copy.review} locked={action.pending} onClose={() => setConfirming(false)}>
          <Notice tone="risk">{partial ? copy.partialHint : copy.reviewHint}</Notice>
          <dl className="facts">
            <dt>{copy.original}</dt><dd>{order.orderNo}</dd>
            <dt>{copy.all}</dt><dd className="number">{formatPrice(order.totalCents)}</dd>
            <dt>{copy.amount}</dt><dd className="number"><strong>{formatPrice(ticket.refundCents ?? order.totalCents)}</strong></dd>
            <dt>{copy.reply}</dt><dd className="preserve">{text.trim()}</dd>
          </dl>
          <div className="actions">
            <Button disabled={action.pending} onClick={() => setConfirming(false)}>{common.back}</Button>
            <Button variant="danger" disabled={disabled} busy={action.pending}
              onClick={() => submit('REFUND')}>{partial ? copy.partialConfirm : copy.confirm}</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
