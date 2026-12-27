/** 变更原单。备注、改址、单行降价和取消共用依据与版本，不共用业务字段。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AdminOrderResponse, OrderChange } from '@liteshop/shared-types'
import Dialog from '../../components/Dialog'
import FormActions from '../../components/FormActions'
import Notice from '../../components/Notice'
import useDebounceAction from '../../hooks/useDebounceAction'
import { orderService } from '../../services/orders'
import { formatPrice } from '../../utils/format'
import { changeOptions, orderPatch, reducedTotal } from './adjustment'
import { orderCopy as copy } from './copy'

/** 只在入口允许时读取、回显原单地址。 */
interface ChangeDialogProps {
  order: AdminOrderResponse
  onClose: () => void
  onSaved: (updated: AdminOrderResponse) => void
}

/** 原因和改价均以本次打开的订单修订号提交，版本冲突时请先重新查单。 */
export default function ChangeDialog({ order, onClose, onSaved }: ChangeDialogProps) {
  const [action, setAction] = useState<OrderChange['action']>('NOTE')
  const [skuId, setSkuId] = useState('')
  const [cents, setCents] = useState('')
  const [warning, setWarning] = useState('')
  const save = useDebounceAction({ perform: orderService.change, onSuccess: onSaved })
  const items = order.groups.flatMap(group => group.items).filter(item => item.priceCents > 1)
  const line = items.find(item => item.skuId === skuId)
  const total = reducedTotal(order.totalCents, line, Number(cents))
  const address = order.deliveryAddress

  /** 点击时再次校验有效期，防止长时间停留的改价草稿误提交。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = orderPatch(order, action, new FormData(event.currentTarget), line)
    if (!body) return setWarning(copy.invalidChange)
    setWarning('')
    save.run({ orderId: order.id, body })
  }

  return (
    <Dialog title={copy.change} onClose={onClose} locked={save.pending}>
      <strong>{order.orderNo} · {formatPrice(order.totalCents)}</strong>
      <p className="hint">{copy.changeHint}</p>
      <form className="stack" autoComplete="off" onSubmit={submit}>
        <fieldset className="stack" disabled={save.pending}>
          <label className="field">{copy.changeType}
            <select value={action} onChange={event => {
              setAction(event.target.value as OrderChange['action'])
              setSkuId('')
              setCents('')
              setWarning('')
              save.reset()
            }}>
              {changeOptions(order).filter(key => key !== 'PRICE' || items.length > 0)
                .map(key => <option value={key} key={key}>{copy.actions[key]}</option>)}
            </select>
          </label>
          {action === 'CANCEL' && <Notice tone="risk">{copy.pendingCancel}</Notice>}
          {action === 'PRICE' && <>
            <p className="hint">{copy.priceHint}</p>
            <label className="field">{copy.sku}
              <select required value={skuId} onChange={event => { setSkuId(event.target.value); setCents('') }}>
                <option value="">{copy.sku}</option>
                {items.map(item => <option key={item.skuId} value={item.skuId}>
                  {item.title} · {item.skuLabel} · {formatPrice(item.priceCents)}{copy.each(item.quantity)}
                </option>)}
              </select>
            </label>
            {line && <label className="field">{copy.price}
              <input name="priceCents" type="number" min={1} max={line.priceCents - 1} required
                value={cents} onChange={event => setCents(event.target.value)} />
            </label>}
            {total && <p>{copy.revised} <strong>{formatPrice(total)}</strong></p>}
          </>}
          {action === 'ADDRESS' && <>
            <p className="hint">{copy.addressHint}</p>
            <div className="form-grid">
              <label className="field">{copy.name}<input name="name" maxLength={40} required defaultValue={address?.name} /></label>
              <label className="field">{copy.phone}
                <input name="phone" type="tel" required pattern="1[0-9]{10}" defaultValue={address?.phone} />
              </label>
              {(['province', 'city', 'district'] as const).map(field =>
                <label className="field" key={field}>{copy[field]}
                  <input name={field} maxLength={32} required defaultValue={address?.[field]}
                    readOnly={field === 'province' && !!address} />
                </label>)}
            </div>
            <label className="field">{copy.detail}
              <input name="detail" minLength={2} maxLength={160} required defaultValue={address?.detail} />
            </label>
          </>}
          <label className="field">{action === 'NOTE' ? copy.note : copy.reason}
            <textarea key={action} name="reason" required maxLength={300}
              defaultValue={action === 'NOTE' ? order.internalNote : ''} />
          </label>
          <label className="check-line" key={action}><input type="checkbox" required />{copy.confirmChange}</label>
        </fieldset>
        <FormActions action={save} warning={warning} blocked={action === 'PRICE' && !total} danger={action === 'CANCEL'} />
      </form>
    </Dialog>
  )
}
