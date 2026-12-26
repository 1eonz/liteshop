/** 召回分为原因录入和最终核对两步。确认前不调用接口，成功后保留影响订单引用。 */
import { useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { RecallResponse, StockBatch } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import Notice from '../../../components/Notice'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { common } from '../../../i18n/common'
import { productService } from '../../../services/products'
import { productCopy as copy } from '../copy'

/** 摘要和批次均在打开表单时锁定，避免列表刷新后误操作其他批次。 */
interface RecallDialogProps {
  title: string
  batch: StockBatch
  onClose: () => void
  onSaved: (result: RecallResponse) => void
}

/** 核对阶段使用只读快照，修改时需重新确认。 */
export default function RecallDialog({ title, batch, onClose, onSaved }: RecallDialogProps) {
  const controls = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const [reason, setReason] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [review, setReview] = useState(false)
  const recall = useDebounceAction({ perform: productService.recall, onSuccess: onSaved })

  /** 不把首个确认按钮当成提交动作，空白原因不能通过。 */
  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = reason.trim()
    if (!normalized || normalized.length > 160) {
      setInvalid(true)
      return
    }
    setReason(normalized)
    setReview(true)
  }

  // 两个阶段会替换触发按钮。核对时落在安全的返回键，避免连续回车直接执行召回。
  useLayoutEffect(() => {
    if (review) controls.current?.querySelector('button')?.focus()
    else input.current?.focus()
  }, [review])

  return (
    <Dialog title={copy.recallTitle} onClose={onClose} locked={recall.pending}>
      <strong>{title}</strong>
      <dl className="facts">
        <dt>{copy.lot}</dt><dd>{batch.lotNo}</dd>
        <dt>{copy.expiry}</dt><dd>{batch.expiresOn}</dd>
        <dt>{copy.physical}</dt><dd className="number">{batch.physical}</dd>
        <dt>{copy.locked}</dt><dd className="number">{batch.locked}</dd>
      </dl>
      <Notice tone="risk">{review ? copy.irreversible : copy.recallHint}</Notice>
      {review ? (
        <>
          <div><h3>{copy.recallReason}</h3><p className="preserve">{reason}</p></div>
          <Notice error={recall.error} />
          <div className="actions" ref={controls}>
            <Button disabled={recall.pending} onClick={() => setReview(false)}>{common.back}</Button>
            <Button variant="danger" busy={recall.pending} disabled={recall.disabled}
              onClick={() => recall.run({ batchId: batch.id, body: { reason } })}>{copy.confirm}</Button>
          </div>
        </>
      ) : (
        <form className="stack" onSubmit={prepare}>
          <label className="field">
            {copy.recallReason}
            <textarea ref={input} required maxLength={160} autoComplete="off" value={reason} aria-invalid={invalid}
              aria-describedby={invalid ? 'reason-error' : undefined}
              onChange={event => {
                setReason(event.target.value)
                setInvalid(false)
              }} />
          </label>
          {invalid && <Notice tone="risk"><span id="reason-error">{copy.invalidReason}</span></Notice>}
          <div className="actions">
            <Button onClick={onClose}>{common.cancel}</Button>
            <Button type="submit" variant="outline-danger">{copy.review}</Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
