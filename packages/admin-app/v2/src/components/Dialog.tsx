/** 原生模态框统一处理焦点、Esc 和背景不可操作，不接管业务表单状态。 */
import { useId, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { common } from '../i18n/common'
import Button from './Button'

/** locked 仅在关键提交进行中使用，避免误关后重复发起不可逆动作。 */
interface DialogProps {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  locked?: boolean
}

/** 每层独立绑定返回焦点，支持从召回结果继续查看订单等嵌套操作。 */
export default function Dialog(props: DialogProps) {
  const { title, onClose, children, wide, locked } = props
  const panel = useRef<HTMLDialogElement>(null)
  const heading = useId()

  useLayoutEffect(() => {
    const element = panel.current
    if (!element) return
    const trigger = document.activeElement
    element.showModal()
    return () => {
      element.close()
      // 列表刷新后原操作可能消失，焦点回到仍存活的上一层或主内容。
      const outer = Array.from(document.querySelectorAll('dialog[open]')).at(-1)
      const fallback = outer?.querySelector('h2') ?? document.getElementById('main')
      const restore = trigger instanceof HTMLElement && trigger.isConnected
        && !trigger.matches(':disabled') && (!outer || outer.contains(trigger))
      const target = restore ? trigger : fallback
      if (target instanceof HTMLElement) target.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog ref={panel} aria-modal="true" aria-labelledby={heading} data-wide={wide}
      onCancel={event => {
        // React 会把原生 cancel 合成冒泡事件。只由最上层处理，禁止 Esc 同时关闭外层表单。
        event.preventDefault()
        event.stopPropagation()
        if (event.target === event.currentTarget && !locked) onClose()
      }}>
      <div className="dialog-head">
        <h2 id={heading} tabIndex={-1}>{title}</h2>
        <Button className="icon-button" variant="text" aria-label={common.close}
          onClick={onClose} disabled={locked}><X aria-hidden /></Button>
      </div>
      <div className="dialog-body stack">{children}</div>
    </dialog>
  )
}
