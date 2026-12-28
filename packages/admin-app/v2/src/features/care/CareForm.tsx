/** 登记单次人工服务或通知重试。草稿只存在于本次弹窗，不沿用上一笔处理说明。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { CareCreate, OrderCareResponse } from '@liteshop/shared-types'
import Dialog from '../../components/Dialog'
import FormActions from '../../components/FormActions'
import Notice from '../../components/Notice'
import useDebounceAction from '../../hooks/useDebounceAction'
import { careService } from '../../services/care'
import { common } from '../../i18n/common'
import { careCopy as copy } from './copy'
import { careDraft, checkedCare } from './policy'

/** 当前通知来自同单查询。写入成功后由父组件用服务端返回的完整记录覆盖原列表。 */
interface CareFormProps {
  initial: CareCreate
  detail: OrderCareResponse
  orderNo: string
  pharmacy: boolean
  onClose: () => void
  onSaved: (detail: OrderCareResponse) => void
}

/** 说明和结果必须人工填写，失败时保持现有输入以便按原意图核对重试。 */
export default function CareForm({
  initial,
  detail,
  orderNo,
  pharmacy,
  onClose,
  onSaved,
}: CareFormProps) {
  const [draft, setDraft] = useState(initial)
  const [warning, setWarning] = useState('')
  const action = useDebounceAction({
    perform: (body: CareCreate, id) =>
      careService
        .record({ orderId: detail.orderId, body }, id)
        .then((value) => checkedCare(value, detail.orderId, orderNo)),
    onSuccess: onSaved,
  })

  /** 提交时再次核对通知及药师资格，不能发送其他操作遗留的字段。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = careDraft(draft, detail, pharmacy)
    if (!body) return setWarning(copy.invalid)
    setWarning('')
    action.run(body)
  }

  return (
    <Dialog title={copy.kind[draft.kind]} locked={action.pending} onClose={onClose}>
      <strong>{orderNo}</strong>
      {draft.noticeId && (
        <p className="muted">
          {copy.noticeId} · {draft.noticeId}
        </p>
      )}
      {draft.kind === 'PHARMACY' && <Notice>{copy.recordHint}</Notice>}
      {draft.kind === 'RETRY' && <Notice>{copy.retryHint}</Notice>}
      <form className="stack" onSubmit={submit} autoComplete="off">
        <fieldset className="stack" disabled={action.pending}>
          {draft.kind === 'FOLLOW_UP' && (
            <label className="field">
              {copy.result}
              <select
                required
                value={draft.outcome ?? ''}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    outcome: event.target.value as CareCreate['outcome'],
                  })
                }
              >
                <option value="">{common.noValue}</option>
                {Object.entries(copy.outcomes).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {draft.outcome === 'DISPOSED' && <Notice tone="risk">{copy.disposedHint}</Notice>}
          <label className="field">
            {copy.note}
            <textarea
              required
              maxLength={300}
              value={draft.note}
              aria-describedby="care-note-hint"
              onChange={(event) => setDraft({ ...draft, note: event.target.value })}
            />
          </label>
          <p className="hint" id="care-note-hint">
            {copy.hint}
          </p>
        </fieldset>
        <FormActions
          action={action}
          label={draft.kind === 'RETRY' ? copy.retry : copy.confirm}
          warning={warning}
          blocked={draft.kind === 'PHARMACY' && !pharmacy}
        />
      </form>
    </Dialog>
  )
}
