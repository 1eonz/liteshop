/** 官网工具栏。快捷键、导入与生成统一使用画布持有的操作锁，切换视图不写入磁盘。 */
import { useEffect, useRef, type ReactNode } from 'react'
import {
  Undo2,
  Redo2,
  Eye,
  EyeOff,
  Monitor,
  Smartphone,
  Save,
  Upload,
  Download,
  RotateCcw,
  PackageCheck,
} from 'lucide-react'
import type { useDraft } from './useDraft'
import type { History } from './model'
import { travel } from './model'
import { siteService } from './service'
import { words } from './words'

/** 仅使用图标的操作必须同时给出悬浮提示、名称和禁用原因对应的可操作状态。 */
interface ToolProps {
  title: string
  children: ReactNode
  disabled?: boolean
  action: () => void
  pressed?: boolean
}
/** 工具栏图标动作不触发表单默认提交。 */
export function Tool({ title, children, disabled, action, pressed }: ToolProps) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={action}
    >
      {children}
    </button>
  )
}

/** 仅在当前版本已读取后渲染，外层继续持有画布视图状态。 */
interface ToolbarProps {
  draft: ReturnType<typeof useDraft>
  history: History
  pageName: string
  mobile: boolean
  preview: boolean
  setMobile: (value: boolean) => void
  setPreview: (value: boolean) => void
}
/** 磁盘保存与静态构建共享互斥，合法草稿允许单独导出后恢复。 */
export default function Toolbar({
  draft,
  history,
  pageName,
  mobile,
  preview,
  setMobile,
  setPreview,
}: ToolbarProps) {
  const { busy, dirty, invalid, setHistory } = draft
  const { site } = history.current
  const blocked = busy || preview
  const file = useRef<HTMLInputElement>(null)
  // 快捷保存与按钮走同一把同步锁，长按组合键不会产生额外写入。输入法选词期间不接管按键。
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.isComposing || event.defaultPrevented) return
      if (event.key === 'Escape' && preview) setPreview(false)
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== 's'
      )
        return
      event.preventDefault()
      if (!event.repeat && !busy && !preview) draft.save()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [busy, draft, preview, setPreview])

  return (
    <>
      <header className="studio-toolbar">
        <strong>{words.title}</strong>
        <div className="studio-tools">
          <Tool
            title={words.undo}
            disabled={blocked || !history.past.length}
            action={() => {
              draft.setMessage('')
              setHistory(travel(history))
            }}
          >
            <Undo2 />
          </Tool>
          <Tool
            title={words.redo}
            disabled={blocked || !history.future.length}
            action={() => {
              draft.setMessage('')
              setHistory(travel(history, true))
            }}
          >
            <Redo2 />
          </Tool>
          <Tool title={words.load} disabled={blocked} action={draft.reload}>
            <RotateCcw />
          </Tool>
          <Tool title={words.import} disabled={blocked} action={() => file.current?.click()}>
            <Upload />
          </Tool>
          <input
            hidden
            type="file"
            ref={file}
            accept="application/json,.json"
            aria-label={words.import}
            onChange={(e) => {
              const item = e.target.files?.[0]
              e.target.value = ''
              if (item) draft.importDraft(item)
            }}
          />
          <Tool title={words.download} disabled={busy || !!invalid} action={() => siteService.download(site)}>
            <Download />
          </Tool>
        </div>
        <div className="studio-tools">
          <Tool title={words.desktop} pressed={!mobile} action={() => setMobile(false)}>
            <Monitor />
          </Tool>
          <Tool title={words.mobile} pressed={mobile} action={() => setMobile(true)}>
            <Smartphone />
          </Tool>
          <button disabled={busy || (!!invalid && !preview)} onClick={() => setPreview(!preview)}>
            {preview ? <EyeOff /> : <Eye />}
            {preview ? words.exit : words.preview}
          </button>
        </div>
        <div className="studio-tools">
          <button
            aria-keyshortcuts="Control+S Meta+S"
            disabled={blocked || !!invalid || !dirty}
            onClick={draft.save}
          >
            <Save />
            {words.save}
          </button>
          <button className="studio-primary" disabled={blocked || dirty || !!invalid} onClick={draft.build}>
            <PackageCheck />
            {words.build}
          </button>
        </div>
      </header>
      <div className="studio-status" role="status">
        <span>
          {pageName} · {draft.progress || (dirty ? words.dirty : words.saved)}
        </span>
        <span>{invalid || draft.message}</span>
      </div>
    </>
  )
}
