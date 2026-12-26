/** 门店操作行使用原生复选框和 switch 语义，可通过空格切换。 */
import { copy } from '../copy'

/** 限制依据由经营表单传入，控件不自行计算资质。 */
interface SwitchRowProps {
  title: string
  hint: string
  checked: boolean
  disabled?: boolean
  approved?: boolean
  actual?: string
  duty?: boolean
  onChange: (checked: boolean) => void
}

/** 开关附带文字状态，未核准的类别允许从已开切回关闭。 */
export default function SwitchRow(props: SwitchRowProps) {
  const { title, hint, checked, disabled, approved, actual, onChange, duty } = props
  const enabledText = duty ? copy.onDuty : copy.enabled
  const disabledText = duty ? copy.offDuty : copy.disabled

  return (
    <label className="switch-row">
      <span>
        <span className="row">
          <strong>{title}</strong>
          {approved !== undefined && (
            <span className="badge" data-tone={approved ? undefined : 'risk'}>
              {approved ? copy.licensed : copy.unlicensed}
            </span>
          )}
        </span>
        {actual && <span className="hint">{copy.actual} · <strong>{actual}</strong></span>}
        <span className="hint">{hint}</span>
      </span>
      <span className="row">
        <span>{checked ? enabledText : disabledText}</span>
        <input type="checkbox" role="switch" checked={checked} aria-label={title}
          disabled={disabled} onChange={event => onChange(event.target.checked)} />
      </span>
    </label>
  )
}
