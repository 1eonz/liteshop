/** 统一表单提交的加载与错误展示，写入语义及重试标识保留在业务层。 */
import Button from './Button'
import Notice from './Notice'
import { common } from '../i18n/common'
import { RequestError } from '../services/http/protocol'

/** 默认按钮使用提交语义；额外禁用条件由当前表单提供。 */
interface FormActionsProps {
  action: { pending: boolean, disabled: boolean, error: Error | null }
  label?: string
  warning?: string
  blocked?: boolean
  danger?: boolean
}

/** 网络错误保留直接重试；遇到版本冲突则明确提示重新核实。 */
export default function FormActions(props: FormActionsProps) {
  const { action, label = common.confirm, warning, blocked, danger } = props
  const conflict = action.error instanceof RequestError && action.error.status === 409
  return (
    <>
      <Notice tone="risk" error={action.error}>{warning || (conflict ? common.draftConflict : '')}</Notice>
      <div className="actions">
        <Button type="submit" variant={danger ? 'danger' : 'primary'}
          busy={action.pending} disabled={blocked || action.disabled}>{label}</Button>
      </div>
    </>
  )
}
