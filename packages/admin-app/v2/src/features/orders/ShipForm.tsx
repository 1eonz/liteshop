/** 一次提交全部履约组，预览时核对包裹，出库提交中禁止改号和关闭本弹窗。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AdminOrderResponse, Shipment } from '@liteshop/shared-types'
import Button from '../../components/Button'
import Dialog from '../../components/Dialog'
import Notice from '../../components/Notice'
import { common } from '../../i18n/common'
import { departmentName } from '../../i18n/status'
import useDebounceAction from '../../hooks/useDebounceAction'
import { orderService } from '../../services/orders'
import { compact, shipmentProblem } from './shipping'
import { orderCopy as copy } from './copy'

/** 外层已确认可发货，完成后回传整份服务端结果，失败先复查原单。 */
interface ShipFormProps {
  order: AdminOrderResponse
  syncing: boolean
  onSaved: (value: AdminOrderResponse) => void
  onReview: (error: Error) => void
}

/** 表单名按服务端分组生成，不允许用户自行增加或删除履约组。 */
export default function ShipForm({ order, syncing, onSaved, onReview }: ShipFormProps) {
  const [proposed, setProposed] = useState<Shipment[]>()
  const [problem, setProblem] = useState<ReturnType<typeof shipmentProblem>>()
  const ship = useDebounceAction({
    perform: orderService.ship,
    cooldownMs: 500,
    onSuccess: onSaved,
    onError: error => {
      setProposed(undefined)
      onReview(error)
    },
  })

  /** 先生成不可变的预览快照，最终提交仅发送这份已核对的数据。 */
  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const shipments = order.groups.map(({ department }) => ({
      department,
      carrier: compact(String(form.get(department + '-carrier') ?? '')),
      trackingNo: compact(String(form.get(department + '-tracking') ?? '')),
    }))
    const issue = shipmentProblem(shipments)
    setProblem(issue)
    if (!issue) setProposed(shipments)
  }

  return (
    <form onSubmit={preview} className="stack section" autoComplete="off">
      <div><h3>{copy.packing}</h3><p className="hint">{copy.packHint}</p></div>
      {order.groups.map(({ department }) => (
        <fieldset key={department} disabled={syncing || ship.pending}>
          <legend><strong>{departmentName[department]}</strong></legend>
          <div className="shipping-fields">
            <label className="field">{copy.carrier}
              <input name={department + '-carrier'} maxLength={40} required
                aria-invalid={Boolean(problem)} aria-describedby={problem ? 'package-error' : undefined} />
            </label>
            <label className="field">{copy.tracking}
              <input name={department + '-tracking'} maxLength={64} required
                aria-invalid={Boolean(problem)} aria-describedby={problem ? 'package-error' : undefined} />
            </label>
          </div>
        </fieldset>
      ))}
      {problem && <Notice tone="risk"><span id="package-error">{copy[problem]}</span></Notice>}
      <div className="actions">
        <Button variant="primary" type="submit" disabled={ship.disabled || syncing}>{copy.ship}</Button>
      </div>
      {proposed && (
        <Dialog title={copy.verify} locked={ship.pending} onClose={() => setProposed(undefined)}>
          <Notice>{copy.verifyHint}</Notice>
          {proposed.map(item => (
            <div key={item.department}>
              <strong>{departmentName[item.department]}</strong>
              <p className="numeric">{item.carrier} · {item.trackingNo}</p>
            </div>
          ))}
          <div className="actions">
            <Button disabled={ship.pending} onClick={() => setProposed(undefined)}>{common.back}</Button>
            <Button variant="primary" disabled={ship.disabled || syncing} busy={ship.pending}
              onClick={() => ship.run({ orderId: order.id, body: { shipments: proposed } })}>
              {copy.confirm}
            </Button>
          </div>
        </Dialog>
      )}
    </form>
  )
}
