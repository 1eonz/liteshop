/** 已保存草稿的短时授权。仅在当前版本的编辑器内存显示，重读、切店或到期后移除。 */
import { useEffect, useState } from 'react'
import { Ban, Smartphone } from 'lucide-react'
import type { PreviewResponse } from '@liteshop/shared-types'
import Button from '../../../../components/Button'
import Dialog from '../../../../components/Dialog'
import Notice from '../../../../components/Notice'
import useDebounceAction from '../../../../hooks/useDebounceAction'
import { storePagesService } from '../../../../services/storePages'
import { formatTime } from '../../../../utils/format'
import { editorCopy as copy } from '../copy'
import TrialCode from './TrialCode'

/** 页面未保存、仍在写入或只包含占位组件时禁止签发。 */
interface PreviewAccessProps {
  pageId?: number
  revision: number
  disabled: boolean
}

/** 签发和撤销分别锁定，过期后销毁场景码。关闭弹窗不会代替实际撤销。 */
export default function PreviewAccess({ pageId, revision, disabled }: PreviewAccessProps) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState<PreviewResponse>()
  const [message, setMessage] = useState('')
  const issue = useDebounceAction({
    perform: storePagesService.issue,
    onSuccess: data => {
      setMessage('')
      setValue(data)
    },
  })
  const revoke = useDebounceAction({
    perform: storePagesService.revoke,
    onSuccess: () => {
      setValue(undefined)
      setMessage(copy.revoked)
    },
  })

  useEffect(() => {
    if (!value) return
    const expires = Date.parse(value.expiresAt)
    /** 浏览器挂起计时器后恢复时，同步核对服务器给出的绝对截止时间。 */
    function expire() {
      if (Date.now() >= expires || !Number.isFinite(expires)) {
        setValue(undefined)
        setMessage(copy.expired)
      }
    }
    const timer = window.setTimeout(expire, Math.max(0, expires - Date.now()))
    document.addEventListener('visibilitychange', expire)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', expire)
    }
  }, [value])

  return <>
    <Button disabled={!value && (!pageId || disabled)} onClick={() => setOpen(true)}>
      <Smartphone aria-hidden />{copy.shortPreview}
    </Button>
    {open && <Dialog title={copy.shortPreview} locked={issue.pending || revoke.pending} onClose={() => setOpen(false)}>
      <p>{copy.version} {revision} · {copy.codeHint}</p>
      {message && <p role="status">{message}</p>}
      {value ? <>
        <label className="field">{copy.code}<input readOnly autoComplete="off" value={value.code}
          onFocus={event => event.target.select()} /></label>
        <p>{copy.expires} {formatTime(value.expiresAt)}</p>
        {/* 本机只允许手动输入。撤销时立即卸载取图查询，撤销失败也不会自动重新取图。 */}
        {__LOCAL__ ? <p className="muted">{copy.manualPreview}</p> : (
          !revoke.pending && <TrialCode key={value.id} preview={value} />
        )}
        <Notice error={revoke.error} />
        <Button variant="outline-danger" disabled={revoke.disabled} busy={revoke.pending}
          onClick={() => revoke.run(value.id)}><Ban aria-hidden />{copy.revoke}</Button>
      </> : <>
        <Notice error={issue.error} />
        <Button variant="primary" disabled={!pageId || disabled || issue.disabled || revoke.pending}
          busy={issue.pending} onClick={() => {
            if (pageId && !disabled) {
              revoke.reset()
              issue.run({ pageId, revision })
            }
          }}>{copy.issue}</Button>
      </>}
    </Dialog>}
  </>
}
