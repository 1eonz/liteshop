/** 经营表单只维护当前版本的可修改字段，所有其他资料以服务端展示为准。 */
import { useState } from 'react'
import type { AdminSettingsResponse, StoreSettings } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Notice from '../../../components/Notice'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { common } from '../../../i18n/common'
import { departmentName } from '../../../i18n/status'
import { settingsService } from '../../../services/settings'
import { RequestError } from '../../../services/http/protocol'
import SwitchRow from './SwitchRow'
import { copy } from '../copy'

/** 冲突时父层重新取数并按版本与许可范围更换表单，禁止把旧草稿直接合入。 */
interface SettingsFormProps {
  settings: AdminSettingsResponse
  syncing: boolean
  onSaved: (value: AdminSettingsResponse) => void
  onConflict: (status: 403 | 409) => void
  onChange: () => void
}

/** 仅当前草稿变化且在许可范围内时允许保存。 */
export default function SettingsForm(props: SettingsFormProps) {
  const { settings, syncing, onSaved, onConflict, onChange } = props
  const { privateEnabled, otcEnabled, pharmacistOnDuty, revision } = settings
  const [draft, setDraft] = useState<StoreSettings>({ privateEnabled, otcEnabled, pharmacistOnDuty, revision })
  const save = useDebounceAction({
    perform: settingsService.update,
    onSuccess: onSaved,
    onError: error => {
      if (error instanceof RequestError && (error.status === 403 || error.status === 409)) {
        onConflict(error.status)
      }
    },
  })
  const changed = draft.privateEnabled !== privateEnabled || draft.otcEnabled !== otcEnabled
    || draft.pharmacistOnDuty !== pharmacistOnDuty
  const violation = (draft.privateEnabled && !settings.privateAllowed) || (draft.otcEnabled && !settings.otcAllowed)
  const locked = syncing || save.pending
  // 许可可自然失效，实际营业只按已保存快照计算，草稿在保存成功前不改变此结论。
  const privateState = privateEnabled && settings.privateAllowed ? copy.active : copy.inactive
  const otcActivity = pharmacistOnDuty ? copy.active : copy.browse
  const otcState = otcEnabled && settings.otcAllowed ? otcActivity : copy.inactive

  /** 草稿修改不联动另一个经营开关，也不自动变更药师值班。 */
  function change(patch: Partial<StoreSettings>) {
    setDraft(previous => ({ ...previous, ...patch }))
    save.reset()
    onChange()
  }

  return (
    <form className="surface padded stack" onSubmit={event => {
      event.preventDefault()
      if (!locked && changed && !violation) save.run(draft)
    }}>
      <h2>{copy.switches}</h2>
      <fieldset disabled={locked}>
        <SwitchRow title={departmentName.PRIVATE} hint={copy.private}
          approved={settings.privateAllowed} actual={privateState} checked={draft.privateEnabled}
          disabled={!draft.privateEnabled && !settings.privateAllowed}
          onChange={value => change({ privateEnabled: value })} />
        <SwitchRow title={departmentName.OTC} hint={copy.otc}
          approved={settings.otcAllowed} actual={otcState} checked={draft.otcEnabled}
          disabled={!draft.otcEnabled && !settings.otcAllowed}
          onChange={value => change({ otcEnabled: value })} />
        <SwitchRow duty title={copy.pharmacist} hint={copy.pharmacistInfo}
          checked={draft.pharmacistOnDuty} onChange={value => change({ pharmacistOnDuty: value })} />
      </fieldset>
      {violation && <Notice tone="risk">{copy.disallowed}</Notice>}
      <Notice error={save.error} />
      <div className="spread">
        <span className="muted">{changed ? copy.changed : copy.noChange}</span>
        <div className="actions">
          <Button disabled={locked || !changed}
            onClick={() => change({ privateEnabled, otcEnabled, pharmacistOnDuty })}>{common.reset}</Button>
          <Button type="submit" variant="primary" busy={save.pending}
            disabled={!changed || save.disabled || locked || violation}>{common.save}</Button>
        </div>
      </div>
    </form>
  )
}
