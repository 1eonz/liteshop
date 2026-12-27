/** 员工新增、改岗与重置。通过显式重置开关控制口令输入，不回填或读取旧口令。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { StaffCreate, StaffResponse } from '@liteshop/shared-types'
import Dialog from '../../../components/Dialog'
import FormActions from '../../../components/FormActions'
import { accountCopy } from '../../../features/session/copy'
import { validPassword } from '../../../features/session/password'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { roleName } from '../../../i18n/status'
import { teamService } from '../../../services/team'
import { fieldValue } from '../../../utils/form'
import { copy, roles } from '../copy'

/** 新建不传成员，已有账号携带最初读取到的版本。 */
interface StaffDialogProps {
  staff?: StaffResponse
  onClose: () => void
  onSaved: () => void
}

/** 更新时主动确认撤权；仅在需要密码时生成写入字段。 */
export default function StaffDialog({ staff, onClose, onSaved }: StaffDialogProps) {
  const [position, setPosition] = useState<StaffCreate['position'] | ''>(
    staff && staff.position !== 'OWNER' ? staff.position : '',
  )
  const [passwordRequired, setPasswordRequired] = useState(!staff)
  const [warning, setWarning] = useState('')
  const save = useDebounceAction({ perform: teamService.save, onSuccess: onSaved })

  /** 不发送空密码；无实质变更也不触发撤权。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!position || !Object.hasOwn(roles, position)) return setWarning(copy.missing)
    const data = new FormData(event.currentTarget)
    const password = String(data.get('password') ?? '')
    if (passwordRequired && !validPassword(password)) return setWarning(accountCopy.invalid)
    if (passwordRequired && password !== data.get('repeat')) return setWarning(accountCopy.mismatch)
    setWarning('')
    if (!staff) return save.run({ body: { username: fieldValue(data, 'username'), password, position } })
    const active = data.has('active')
    if (!passwordRequired && active === staff.active && position === staff.position) return setWarning(copy.unchanged)
    save.run({ staffId: staff.id, body: {
      revision: staff.revision, position, active, ...(passwordRequired ? { password } : {}),
    } })
  }

  return (
    <Dialog title={staff ? copy.edit : copy.add} locked={save.pending} onClose={onClose}>
      <form className="stack" onSubmit={submit} autoComplete="off">
        <fieldset className="stack" disabled={save.pending}>
          {staff ? <strong>{staff.username}</strong> : <label className="field">{copy.account}
            <input name="username" required minLength={3} maxLength={40} pattern="[a-z][a-z0-9_\-]{2,39}" />
            <span className="hint">{copy.usernameHint}</span>
          </label>}
          <label className="field">{copy.role}
            <select value={position} required onChange={event => setPosition(event.target.value as StaffCreate['position'])}>
              <option value="">{copy.choose}</option>
              {(Object.keys(roles) as StaffCreate['position'][]).map(role =>
                <option key={role} value={role}>{roleName[role]}</option>)}
            </select>
            {position && <span className="hint">{roles[position]}</span>}
          </label>
          {staff && <div className="row">
            <label className="check-line"><input name="active" type="checkbox" defaultChecked={staff.active} />{copy.enabled}</label>
            <label className="check-line"><input type="checkbox" checked={passwordRequired}
              onChange={event => setPasswordRequired(event.target.checked)} />{copy.reset}</label>
          </div>}
          {passwordRequired && <>
            <label className="field">{staff ? accountCopy.next : copy.password}
              <input type="password" autoComplete="new-password" name="password" maxLength={72} required />
              <span className="hint">{accountCopy.invalid}</span>
            </label>
            <label className="field">{accountCopy.repeat}
              <input type="password" autoComplete="new-password" name="repeat" maxLength={72} required />
            </label>
          </>}
          {staff && <label className="check-line risk"><input type="checkbox" required />{copy.revoke}</label>}
        </fieldset>
        <FormActions action={save} warning={warning} />
      </form>
    </Dialog>
  )
}
