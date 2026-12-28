/** 门店经营授权范围内的首页编辑会话。当前只读写本机文件，关闭或授权失效后卸载全部布局。 */
import { useEffect, useReducer, useRef, useState } from 'react'
import { Download, Eye, Redo2, Undo2, Upload } from 'lucide-react'
import type { StoreLayout } from '@liteshop/shared-types/layout'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import { copy as settingsCopy } from '../copy'
import { editorCopy as copy } from './copy'
import { downloadLayout, readLayoutFile } from './files'
import { layoutReducer, startEditor, templateLayout } from './model'
import type { LayoutAction } from './model'
import Canvas from './components/Canvas'
import Inspector from './components/Inspector'
import StoreSample, { FixedShopArea } from './components/StoreSample'
import './editor.css'
import './sample.css'

const initial = templateLayout('standard')

/** 替换请求始终保留待应用内容，导入取消时不影响画布、历史和文件基准。 */
type EditorPrompt = { kind: 'leave' } | { kind: 'template' | 'import'; blocks: StoreLayout }

/** 店铺名称仅用于预览固定区域，不能跟随布局导出。 */
interface StoreEditorProps {
  shop: string
  /** 每次打开时传入已校验的布局。切换草稿时由调用方用 key 重建历史。 */
  initialComponents?: StoreLayout
  /** 只回传内容更改，切换选中项和缩放不触发。 */
  onChange?: (layout: StoreLayout) => void
  onClose: () => void
}

/** 仅在当前弹窗挂载时读取用户选择的文件，保护未导出的修改与键盘编辑上下文。 */
export default function StoreEditor({ shop, initialComponents = initial, onClose, onChange }: StoreEditorProps) {
  const [history, update] = useReducer(layoutReducer, initialComponents, startEditor)
  const [baseline, setBaseline] = useState(initialComponents)
  const lastLayout = useRef(initialComponents)
  const [preview, setPreview] = useState(false)
  const [prompt, setPrompt] = useState<EditorPrompt>()
  const [feedback, setFeedback] = useState<keyof typeof copy.feedback>()
  const file = useRef<HTMLInputElement>(null)
  const reading = useRef(false)
  const downloading = useRef(false)
  const [cooling, setCooling] = useState(false)
  const timer = useRef<number>()
  const { blocks } = history.current
  const dirty = JSON.stringify(blocks) !== JSON.stringify(baseline)
  const busy = feedback === 'reading'
  const risk = feedback === 'invalid' || feedback === 'unreadable' || feedback === 'tooLarge' || feedback === 'exportError'

  /** 旧的下载状态只对当时那份布局有效，后续编辑不沿用上一条成功回执。 */
  function dispatch(action: LayoutAction) {
    if (reading.current) return
    if (action.kind !== 'select') setFeedback(undefined)
    update(action)
  }

  /** 导入文件已有可恢复副本。模板替换保留原基准，退出前需检查是否导出。 */
  function confirm(action: EditorPrompt) {
    setPrompt(undefined)
    if (action.kind === 'leave') return onClose()
    dispatch({ kind: 'replace', blocks: action.blocks })
    if (action.kind === 'import') setBaseline(action.blocks)
    setFeedback(action.kind === 'import' ? 'imported' : 'replaced')
  }

  /** 只有用户主动接受替换或退出后才允许丢弃尚未导出的内容。 */
  function request(action: EditorPrompt) {
    if (dirty) setPrompt(action)
    else confirm(action)
  }

  /** 读取期间冻结编辑区，避免异步文件结果覆盖刚刚完成的编辑。 */
  function importFile(input: HTMLInputElement) {
    const source = input.files?.[0]
    input.value = ''
    if (!source || reading.current) return
    reading.current = true
    setFeedback('reading')
    void readLayoutFile(source).then(result => {
      if (!file.current) return
      reading.current = false
      if (typeof result === 'string') return setFeedback(result)
      setFeedback(undefined)
      request({ kind: 'import', blocks: result })
    })
  }

  /** 快速重复点击仅请求一次下载。异常保留脏稿，浏览器最终接收状态由用户核对。 */
  function exportFile() {
    if (downloading.current || reading.current) return
    downloading.current = true
    setCooling(true)
    timer.current = window.setTimeout(() => {
      downloading.current = false
      setCooling(false)
    }, 500)
    try {
      downloadLayout(blocks)
      setBaseline(blocks)
      setFeedback('exported')
    } catch {
      setFeedback('exportError')
    }
  }

  useEffect(() => {
    if (busy || prompt || preview) return
    /** 删除按钮或画布选项卸载后焦点可能暂回文档，撤销仍须可用。拖放和输入期间保留原控件的按键行为。 */
    function handleKey(event: KeyboardEvent) {
      if (reading.current || event.isComposing || !(event.target instanceof HTMLElement)) return
      if (event.target.closest('input,select,textarea,[contenteditable]') || document.querySelector('.studio-drag')) return
      const key = event.key.toLowerCase()
      if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
        event.preventDefault()
        setFeedback(undefined)
        update({ kind: key === 'y' || event.shiftKey ? 'redo' : 'undo' })
      }
      if (key === 'delete' && !event.repeat && event.target.closest('.studio-item[aria-pressed="true"]')) {
        event.preventDefault()
        setFeedback(undefined)
        update({ kind: 'remove' })
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [busy, preview, prompt])

  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    // 仅回传已提交到视图的快照，避免初次加载和 StrictMode 重放误触发保存。
    if (lastLayout.current === blocks) return
    lastLayout.current = blocks
    onChange?.(blocks)
  }, [blocks, onChange])
  useEffect(() => {
    if (!dirty) return
    /** 刷新或关页交给浏览器提示。未导出内容不写入本机持久缓存。 */
    function guard(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])

  return <Dialog title={settingsCopy.editor + ' · ' + shop} onClose={() => request({ kind: 'leave' })} locked={busy}>
    <div className="studio">
      <div className="studio-toolbar spread">
        <div className="row">
          <span className="badge">{copy.local}</span>
          <span className="muted">{dirty ? copy.unexported : copy.scope}</span>
        </div>
        <div className="row">
          <Button disabled={busy || !history.past.length} onClick={() => dispatch({ kind: 'undo' })}>
            <Undo2 aria-hidden />{copy.undo}
          </Button>
          <Button disabled={busy || !history.future.length} onClick={() => dispatch({ kind: 'redo' })}>
            <Redo2 aria-hidden />{copy.redo}
          </Button>
          <input type="file" hidden ref={file} accept=".json,application/json" aria-label={copy.import}
            onChange={event => importFile(event.currentTarget)} />
          <Button busy={busy} onClick={() => file.current?.click()}><Upload aria-hidden />{copy.import}</Button>
          <Button disabled={busy} onClick={() => setPreview(true)}><Eye aria-hidden />{copy.preview}</Button>
          <Button variant="primary" disabled={busy || cooling} onClick={exportFile}>
            <Download aria-hidden />{copy.export}
          </Button>
        </div>
      </div>
      {feedback && <p role={risk ? 'alert' : 'status'} className={risk ? 'studio-message risk' : 'studio-message accent'}>
        {copy.feedback[feedback]}
      </p>}
      <fieldset className="studio-columns" disabled={busy}>
        <Canvas shop={shop} current={history.current} dispatch={dispatch}
          onTemplate={name => request({ kind: 'template', blocks: templateLayout(name) })} />
        <Inspector key={history.current.selected} current={history.current} dispatch={dispatch} />
      </fieldset>
      {preview && <Dialog title={copy.previewTitle} onClose={() => setPreview(false)}>
        <p className="muted">{copy.previewHelp}</p>
        <div className="studio-phone">
          <FixedShopArea shop={shop} />
          {blocks.map(block => <div key={block.id} className="studio-block" data-preset={block.preset}>
            <StoreSample block={block} preview />
          </div>)}
        </div>
        <p className="muted">{copy.fixed}</p>
      </Dialog>}
      {prompt && <Dialog title={prompt.kind === 'leave' ? copy.leaveTitle : copy.replaceTitle} onClose={() => setPrompt(undefined)}>
        <p>{prompt.kind === 'leave' ? copy.leaveInfo : copy.replaceInfo}</p>
        <div className="actions">
          <Button onClick={() => setPrompt(undefined)}>{copy.stay}</Button>
          <Button variant="danger" onClick={() => confirm(prompt)}>{prompt.kind === 'leave' ? copy.leave : copy.replace}</Button>
        </div>
      </Dialog>}
    </div>
  </Dialog>
}
