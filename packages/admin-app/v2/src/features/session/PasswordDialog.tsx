/** 个人改密只读取当前表单，提交后由会话层同步清除所有查询和工作草稿。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import Button from '../../components/Button'
import Dialog from '../../components/Dialog'
import Notice from '../../components/Notice'
import useDebounceAction from '../../hooks/useDebounceAction'
import { sessionService } from '../../services/session'
import { accountCopy as copy } from './copy'
import { validPassword } from './password'

/** 成功退出与放弃本次编辑由父层分别处理。 */
interface PasswordDialogProps {
  onClose: () => void
  onChanged: () => void
}

/** 不回显或持久化口令，网络未决时允许原内容带原请求号重试。 */
export default function PasswordDialog({ onClose, onChanged }: PasswordDialogProps) {
  const [warning, setWarning] = useState('')
  const save = useDebounceAction({ perform: sessionService.password, onSuccess: onChanged })

  /** 额外的再次输入字段只做本机确认，不随请求发送。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const currentPassword = String(fields.get('currentPassword'))
    const newPassword = String(fields.get('newPassword'))
    if (!validPassword(newPassword)) return setWarning(copy.invalid)
    if (newPassword !== fields.get('repeat')) return setWarning(copy.mismatch)
    if (currentPassword === newPassword) return setWarning(copy.different)
    setWarning('')
    save.run({ currentPassword, newPassword })
  }

  return (
    <Dialog title={copy.password} onClose={onClose} locked={save.pending}>
      <Notice>{copy.changed}</Notice>
      <form className="stack" onSubmit={submit}>
        <fieldset className="stack" disabled={save.pending}>
          <label className="field">{copy.current}
            <input type="password" name="currentPassword" autoComplete="current-password" maxLength={128} required />
          </label>
          <label className="field">{copy.next}
            <input type="password" name="newPassword" autoComplete="new-password" maxLength={72} required />
          </label>
          <p className="hint">{copy.invalid}</p>
          <label className="field">{copy.repeat}
            <input type="password" name="repeat" autoComplete="new-password" maxLength={72} required />
          </label>
        </fieldset>
        <Notice tone="risk" error={save.error}>{warning}</Notice>
        <Button variant="primary" type="submit" busy={save.pending} disabled={save.disabled}>{copy.save}</Button>
      </form>
    </Dialog>
  )
}
