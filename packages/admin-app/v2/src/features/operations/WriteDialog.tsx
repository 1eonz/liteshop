/** 经营操作共享的提交窗口。业务字段由调用方解析，确认时冻结原始提交内容直至服务端返回。 */
import type { ReactNode } from 'react'
import { useState } from 'react'
import Button from '../../components/Button'
import Dialog from '../../components/Dialog'
import Notice from '../../components/Notice'
import { common } from '../../i18n/common'
import useDebounceAction from '../../hooks/useDebounceAction'
import { outcomeUnknown } from '../../hooks/writeIntent'

/** 调用方决定写入动作和成功后的刷新范围。业务输入只在原生校验通过后读取。 */
interface WriteDialogProps<T> {
  title: string
  children: ReactNode
  read: (form: FormData) => T
  perform: (body: T, requestId: string) => Promise<unknown>
  onSuccess: () => void
  onClose: () => void
  disabled?: boolean
}

/** 未决时重试必须复用原快照。明确失败后允许纠正，提交中禁用退出与二次触发。 */
export default function WriteDialog<T extends object>(props: WriteDialogProps<T>) {
  const [last, setLast] = useState<T>()
  const write = useDebounceAction({ perform: props.perform, onSuccess: props.onSuccess })
  const unknown = !!write.error && outcomeUnknown(write.error)
  return <Dialog title={props.title} locked={write.pending} onClose={props.onClose}>
    <form className="stack" autoComplete="off" onSubmit={event => {
      event.preventDefault()
      if (write.disabled || props.disabled) return
      const value = unknown && last ? last : props.read(new FormData(event.currentTarget))
      setLast(value)
      write.run(value)
    }}>
      <fieldset className="stack" disabled={write.pending || unknown}>{props.children}</fieldset>
      <Notice error={write.error} />
      <div className="actions">
        <Button disabled={write.pending} onClick={props.onClose}>{common.cancel}</Button>
        <Button variant="primary" type="submit" disabled={write.disabled || props.disabled} busy={write.pending}>
          {unknown ? common.retry : common.confirm}
        </Button>
      </div>
    </form>
  </Dialog>
}
