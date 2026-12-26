/** 规格入库表单只创建新批次。服务端返回冲突时保留输入供核对。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AdminSku } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import Notice from '../../../components/Notice'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { common } from '../../../i18n/common'
import { productService } from '../../../services/products'
import { productCopy as copy } from '../copy'
import { stockProblem } from '../inventory'

/** 当前商品和规格来自同一份后台快照，成功后由父层重新读取。 */
interface ReceiveDialogProps {
  title: string
  sku: AdminSku
  onClose: () => void
  onSaved: () => void
}

/** 仅对前后空格做清理，重复批号、临期等规则由接口最终裁定。 */
export default function ReceiveDialog({ title, sku, onClose, onSaved }: ReceiveDialogProps) {
  const [issue, setIssue] = useState<ReturnType<typeof stockProblem>>()
  const receive = useDebounceAction({ perform: productService.receive, onSuccess: onSaved })

  /** 按整数件提交，业务错误可在本表单修正。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = {
      lotNo: String(form.get('lotNo') ?? '').trim(),
      expiresOn: String(form.get('expiresOn') ?? ''),
      quantity: Number(form.get('quantity')),
    }
    const problem = stockProblem(body)
    setIssue(problem)
    if (!problem) receive.run({ skuId: sku.id, body })
  }

  return (
    <Dialog title={copy.add} onClose={onClose} locked={receive.pending}>
      <strong>{title} · {sku.label}</strong>
      <p className="muted" id="receive-hint">{copy.addHint}</p>
      <form onSubmit={submit} className="stack" autoComplete="off">
        <fieldset className="stack" disabled={receive.pending}>
          <label className="field">{copy.lot}
            <input name="lotNo" maxLength={48} required aria-invalid={issue === 'invalidLot'}
              aria-describedby={issue === 'invalidLot' ? 'stock-error' : 'receive-hint'} />
          </label>
          <label className="field">{copy.expiry}
            <input name="expiresOn" type="date" required aria-invalid={issue === 'invalidExpiry'}
              aria-describedby={issue === 'invalidExpiry' ? 'stock-error' : 'receive-hint'} />
          </label>
          <label className="field">{copy.quantity}
            <input name="quantity" type="number" min={1} max={1000000} step={1} required
              aria-invalid={issue === 'invalidQuantity'}
              aria-describedby={issue === 'invalidQuantity' ? 'stock-error' : undefined} />
          </label>
        </fieldset>
        {issue && <Notice tone="risk"><span id="stock-error">{copy[issue]}</span></Notice>}
        <Notice error={receive.error} />
        <div className="actions">
          <Button onClick={onClose} disabled={receive.pending}>{common.cancel}</Button>
          <Button type="submit" variant="primary" busy={receive.pending} disabled={receive.disabled}>{copy.add}</Button>
        </div>
      </form>
    </Dialog>
  )
}
