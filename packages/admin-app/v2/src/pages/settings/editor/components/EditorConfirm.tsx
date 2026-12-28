/** 收拢破坏性操作和发布操作的确认文案，只有确认后才会交由上层派发。 */
import type { StoreLayout } from '@liteshop/shared-types'
import Button from '../../../../components/Button'
import Dialog from '../../../../components/Dialog'
import { editorCopy as copy } from '../copy'

/** 页面切换只存目标编号，文件和模板预先校验后才放进确认框。 */
export type EditorPrompt =
  | { kind: 'leave' | 'navigate' | 'reload' | 'PUBLISH' | 'DELETE' | 'WITHDRAW' | 'RESTORE' }
  | { kind: 'switch'; pageId?: number }
  | { kind: 'import' | 'template'; blocks: StoreLayout }

// 文案依次为标题、影响范围和确认动作。替换布局与导入均可以在历史中撤销。
const prompts = {
  leave: [copy.leaveTitle, copy.leaveInfo, copy.leave],
  navigate: [copy.leaveTitle, copy.leaveInfo, copy.leave],
  switch: [copy.switchTitle, copy.changedPage, copy.switch],
  reload: [copy.reloadTitle, copy.reloadInfo, copy.confirmReload],
  import: [copy.replaceTitle, copy.replaceInfo, copy.replace],
  template: [copy.replaceTitle, copy.replaceInfo, copy.replace],
  PUBLISH: [copy.publishTitle, copy.publishInfo, copy.confirmPublish],
  DELETE: [copy.deleteTitle, copy.deleteInfo, copy.confirmDelete],
  WITHDRAW: [copy.withdrawTitle, copy.withdrawInfo, copy.confirmWithdraw],
  RESTORE: [copy.restoreTitle, copy.restoreInfo, copy.confirmRestore],
} as const

/** 版本与页面名称仅供操作者核对，原操作结果未知时离开要提示后续核验。 */
interface EditorConfirmProps {
  prompt: EditorPrompt
  target?: string
  uncertain: boolean
  onConfirm: (action: EditorPrompt) => void
  onClose: () => void
}

/** 确认框始终位于编辑器上方，Esc 只取消当前确认。 */
export default function EditorConfirm({ prompt, target, uncertain, onConfirm, onClose }: EditorConfirmProps) {
  const [title, info, label] = prompts[prompt.kind]
  return <Dialog title={title} onClose={onClose}>
    {target && <p className="accent">{target}</p>}
    <p>{info}</p>
    {uncertain && <p className="risk">{copy.uncertainExit}</p>}
    <div className="actions">
      <Button onClick={onClose}>{copy.stay}</Button>
      <Button variant={prompt.kind === 'PUBLISH' ? 'primary' : 'danger'} onClick={() => onConfirm(prompt)}>{label}</Button>
    </div>
  </Dialog>
}
