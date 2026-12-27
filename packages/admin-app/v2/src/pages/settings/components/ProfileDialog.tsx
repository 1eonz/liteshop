/** 店主维护核准档案，公示与两类许可同版本提交。只显示店主接口返回的真实依据。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { StoreProfileResponse } from '@liteshop/shared-types'
import Dialog from '../../../components/Dialog'
import FormActions from '../../../components/FormActions'
import LoadBoundary from '../../../components/LoadBoundary'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { settingsService } from '../../../services/settings'
import { fieldValue } from '../../../utils/form'
import { businessInstant, businessInput } from '../../../utils/businessTime'
import { copy } from '../copy'

/** 主页面只需知道保存已完成，随后独立复查开关及授权名称。 */
interface ProfileDialogProps {
  onClose: () => void
  onSaved: () => void
}

/** 提交所用版本和默认值必须来自同一快照。 */
interface ProfileFormProps {
  profile: StoreProfileResponse
  onSubmit: (form: FormData) => void
  footer: React.ReactNode
  locked: boolean
}

/** 允许未登记的新店首次填写；启用各分项时相应截止时间和药学公示立即成为必填。 */
function ProfileForm({ profile, onSubmit, footer, locked }: ProfileFormProps) {
  const [privateAllowed, setPrivate] = useState(profile.privateAllowed)
  const [otcAllowed, setOtc] = useState(profile.otcAllowed)

  /** 控件内仅保存东八区当地数值，提交时显式补时区。 */
  function deadline(key: 'licensedUntil' | 'privateUntil' | 'otcUntil', label: string, required: boolean) {
    return <label className="field">{label}
      <input type="datetime-local" name={key} step={1} defaultValue={businessInput(profile[key])} required={required} />
    </label>
  }

  return (
    <form className="stack" onSubmit={event => {
      event.preventDefault()
      onSubmit(new FormData(event.currentTarget))
    }}>
      <fieldset className="stack" disabled={locked}>
        <div className="form-grid">
          <label className="field">{copy.name}<input name="name" defaultValue={profile.name} maxLength={80} required /></label>
          <label className="field">{copy.support}
            <input type="tel" name="customerPhone" defaultValue={profile.customerPhone} maxLength={32} required />
          </label>
        </div>
        <label className="field">{copy.qualification}
          <textarea name="qualification" defaultValue={profile.qualification} maxLength={500} required />
        </label>
        <p className="hint">{copy.timeHint}</p>
        <div className="form-grid">
          <label className="field">{copy.evidence}
            <input name="evidence" defaultValue={profile.evidence} maxLength={120} required />
          </label>
          {deadline('licensedUntil', copy.deadline, true)}
        </div>
        <div className="form-grid section">
          <div className="stack">
            <label className="check-line"><input type="checkbox" name="privateAllowed" checked={privateAllowed}
              onChange={event => setPrivate(event.target.checked)} />{copy.privateAllowed}</label>
            {deadline('privateUntil', copy.privateUntil, privateAllowed)}
          </div>
          <div className="stack">
            <label className="check-line"><input type="checkbox" name="otcAllowed" checked={otcAllowed}
              onChange={event => setOtc(event.target.checked)} />{copy.otcAllowed}</label>
            {deadline('otcUntil', copy.otcUntil, otcAllowed)}
          </div>
        </div>
        <label className="field">{copy.notice}
          <textarea name="pharmacyNotice" defaultValue={profile.pharmacyNotice} maxLength={500} required={otcAllowed} />
        </label>
        <label className="check-line risk"><input type="checkbox" required />{copy.withdraw}</label>
      </fieldset>
      {footer}
    </form>
  )
}

/** 关闭释放证据与草稿，冲突时不把旧输入自动写回新版本。 */
export default function ProfileDialog({ onClose, onSaved }: ProfileDialogProps) {
  const query = useQuery({ queryKey: ['profile'], queryFn: settingsService.profile })
  const [warning, setWarning] = useState('')
  const save = useDebounceAction({ perform: settingsService.saveProfile, onSuccess: onSaved })

  /** 微信渠道与店号无编辑入口。空的分项到期日按契约提交 null。 */
  function submit(form: FormData, profile: StoreProfileResponse) {
    const customerPhone = fieldValue(form, 'customerPhone')
    if (!/^[0-9 +()-]{5,32}$/.test(customerPhone) || customerPhone.replace(/\D/g, '').length < 5) {
      return setWarning(copy.invalidPhone)
    }
    setWarning('')
    const privateUntil = fieldValue(form, 'privateUntil')
    const otcUntil = fieldValue(form, 'otcUntil')
    save.run({
      revision: profile.revision, name: fieldValue(form, 'name'), customerPhone,
      qualification: fieldValue(form, 'qualification'), evidence: fieldValue(form, 'evidence'),
      pharmacyNotice: fieldValue(form, 'pharmacyNotice'),
      privateAllowed: form.has('privateAllowed'), otcAllowed: form.has('otcAllowed'),
      licensedUntil: businessInstant(fieldValue(form, 'licensedUntil'), profile.licensedUntil),
      privateUntil: privateUntil ? businessInstant(privateUntil, profile.privateUntil) : null,
      otcUntil: otcUntil ? businessInstant(otcUntil, profile.otcUntil) : null,
    })
  }

  return (
    <Dialog title={copy.edit} wide onClose={onClose} locked={save.pending}>
      <LoadBoundary query={query}>{profile =>
        <ProfileForm key={profile.revision} profile={profile} locked={save.pending}
          onSubmit={form => submit(form, profile)} footer={<FormActions action={save} warning={warning} />} />
      }</LoadBoundary>
    </Dialog>
  )
}
