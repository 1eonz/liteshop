/** 维护一次页面编辑的内存历史、文件和弹窗。与服务端确认过的基准始终来自本店查询。 */
import { useEffect, useReducer, useRef, useState } from 'react'
import { Download, Eye, LayoutTemplate, Redo2, Undo2, Upload } from 'lucide-react'
import type { ArtworkResponse, StoreBlock, StoreLayout, StorePagesResponse } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import { copy as settingsCopy } from '../copy'
import { editorCopy as copy } from './copy'
import { downloadLayout, readLayoutFile } from './files'
import { layoutReducer, startEditor, templateLayout } from './model'
import type { LayoutAction } from './model'
import Canvas from './components/Canvas'
import Inspector from './components/Inspector'
import StorePreview from './components/StorePreview'
import PreviewAccess from './components/PreviewAccess'
import TemplateCenter from './components/TemplateCenter'
import ArtworkPicker, { StudioImages } from './components/ArtworkPicker'
import PageControls from './components/PageControls'
import EditorConfirm from './components/EditorConfirm'
import type { EditorPrompt } from './components/EditorConfirm'
import { sameLayout } from './pages'
import usePageWrites from './usePageWrites'
import usePageExit from './usePageExit'

const initial = templateLayout('standard')

/** 父层控制切页和重读。新建成功只更新本页编号，保留创建前的操作历史。 */
interface EditorSessionProps {
  data: StorePagesResponse
  queryKey: readonly string[]
  shop: string
  shopCode: string
  images: ArtworkResponse[]
  onImage: (image: ArtworkResponse) => void
  initialPageId?: number
  deleted: boolean
  reloading: boolean
  reloadError: Error | null
  seed?: StoreLayout
  onSwitch: (pageId?: number, deleted?: boolean, seed?: StoreLayout) => void
  onReload: (pageId?: number) => void
  onClose: () => void
}

/** 文件导入和服务端更新互斥。冲突后保留导出与只读预览，主动重读成功才丢弃本次历史。 */
export default function EditorSession(props: EditorSessionProps) {
  const { data, queryKey, shop, initialPageId, deleted, reloading, reloadError, onSwitch, onReload, onClose } = props
  const [pageId, setPageId] = useState(initialPageId)
  const draft = data.pages.find(page => page.pageId === pageId)
  const [name, setName] = useState(draft?.name ?? '')
  const [history, update] = useReducer(layoutReducer, draft?.components ?? props.seed ?? initial, startEditor)
  const [center, setCenter] = useState(false)
  const [picker, setPicker] = useState<{ at?: number; replacement?: Extract<StoreBlock, { type: 'ARTWORK_AD' }> }>()
  const [preview, setPreview] = useState(false)
  const [prompt, setPrompt] = useState<EditorPrompt>()
  const [feedback, setFeedback] = useState<keyof typeof copy.feedback>()
  const file = useRef<HTMLInputElement>(null)
  const reading = useRef(false)
  const downloading = useRef(false)
  const [cooling, setCooling] = useState(false)
  const timer = useRef<number>()
  const { blocks } = history.current
  const layoutChanged = !sameLayout(blocks, draft?.components ?? initial)
  // 即使复用的布局恰好与默认布局一致，也必须先由操作者明确创建，禁止带入原页面编号自动保存。
  const freshCopy = !pageId && props.seed !== undefined
  const dirty = freshCopy || layoutChanged || name.trim() !== (draft?.name ?? '')
  const importing = feedback === 'reading'
  const writes = usePageWrites({
    queryKey, data, pageId, name, blocks, dirty,
    paused: importing || !!prompt || preview || center || !!picker || reloading || !!reloadError,
    onAccepted: () => setFeedback(undefined),
    onCreated: setPageId,
    onDeleted: id => onSwitch(id, true),
  })
  const busy = importing || reloading || writes.pending
  const frozen = busy || writes.locked || !!reloadError
  const uncertain = writes.failure === 'unknown'
  const guardExit = dirty || uncertain || writes.pending
  const navigate = usePageExit(guardExit || busy, busy, () => {
    setPreview(false)
    setCenter(false)
    setPicker(undefined)
    setPrompt({ kind: 'navigate' })
  })
  const risk = feedback === 'invalid' || feedback === 'unreadable' || feedback === 'tooLarge' || feedback === 'exportError'

  /** 旧的下载状态只对当时那份布局有效，后续编辑不沿用上一条成功回执。 */
  function dispatch(action: LayoutAction) {
    if (reading.current || frozen) return
    if (action.kind === 'add' && action.type === 'ARTWORK_AD' && !action.imageKey) {
      setPicker({ at: action.at })
      return
    }
    if (action.kind !== 'select') setFeedback(undefined)
    update(action)
  }

  /** 打开图库时只保留插入意图，选图成功再写入历史。换图沿用原广告的目标和背景。 */
  function chooseImage(image: ArtworkResponse) {
    if (!picker || frozen || image.department !== 'DAILY') return
    props.onImage(image)
    const { imageKey } = image
    if (picker.replacement) dispatch({ kind: 'edit', block: { ...picker.replacement, imageKey } })
    else dispatch({ kind: 'add', type: 'ARTWORK_AD', imageKey, at: picker.at })
    setPicker(undefined)
  }

  /** 确认时仍使用同一会话和修订号。发布不上传画布，服务端只读取已经保存的页面。 */
  function confirm(action: EditorPrompt) {
    setPrompt(undefined)
    const { revision } = data
    switch (action.kind) {
      case 'leave': return onClose()
      case 'navigate':
        onClose()
        return navigate()
      case 'reload': return onReload(pageId)
      case 'switch': return onSwitch(action.pageId)
      case 'template':
      case 'import':
        dispatch({ kind: 'replace', blocks: action.blocks })
        setFeedback(action.kind === 'import' ? 'imported' : 'replaced')
        return
      case 'PUBLISH':
      case 'DELETE':
        if (!draft || (action.kind === 'PUBLISH' && dirty)) return
        return writes.submit({ revision, action: action.kind, pageId: draft.pageId })
      case 'RESTORE':
      case 'WITHDRAW':
        return writes.submit({ revision, action: action.kind })
    }
  }

  /** 更换模板不影响名称，只有替换未保存的布局时才询问。跨页和退出还需保护未保存的名称。 */
  function request(action: EditorPrompt) {
    if ((action.kind === 'leave' || action.kind === 'switch') && !guardExit) return confirm(action)
    if ((action.kind === 'template' || action.kind === 'import') && !layoutChanged) return confirm(action)
    setPrompt(action)
  }

  /** 发布前明确当前操作对象。撤回和回退针对门店快照，与当前画布可能属于不同页面。 */
  function confirmationTarget() {
    if (prompt?.kind === 'PUBLISH' || prompt?.kind === 'DELETE') {
      return draft?.name + ' · ' + copy.savedRevision + ' ' + data.revision
    }
    if (prompt?.kind === 'RESTORE') return copy.previousRevision + ' ' + data.previous?.revision
    if (prompt?.kind === 'WITHDRAW') return copy.publishedVersion + ' ' + data.published?.revision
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
      setFeedback('exported')
    } catch {
      setFeedback('exportError')
    }
  }

  useEffect(() => {
    if (frozen || prompt || preview || center || picker) return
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
  }, [frozen, preview, prompt, center, picker])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return <Dialog title={settingsCopy.editor + ' · ' + shop} onClose={() => request({ kind: 'leave' })} locked={busy}>
    <StudioImages.Provider value={props.images}>
    <div className="studio">
      <PageControls data={data} name={name} pageId={pageId} dirty={dirty} deleted={deleted}
        hasContent={blocks.some(block => block.type !== 'SPACER')} writes={writes} busy={busy}
        reloadError={reloadError} onName={setName} onRequest={request} />
      <div className="studio-toolbar row">
        <Button disabled={frozen} onClick={() => setCenter(true)}><LayoutTemplate aria-hidden />{copy.center}</Button>
        <Button disabled={frozen || !history.past.length} onClick={() => dispatch({ kind: 'undo' })}>
          <Undo2 aria-hidden />{copy.undo}
        </Button>
        <Button disabled={frozen || !history.future.length} onClick={() => dispatch({ kind: 'redo' })}>
          <Redo2 aria-hidden />{copy.redo}
        </Button>
        <input type="file" hidden ref={file} accept=".json,application/json" aria-label={copy.import}
          onChange={event => importFile(event.currentTarget)} />
        <Button busy={importing} disabled={frozen} onClick={() => file.current?.click()}><Upload aria-hidden />{copy.import}</Button>
        <Button disabled={busy} onClick={() => setPreview(true)}><Eye aria-hidden />{copy.preview}</Button>
        <PreviewAccess key={data.revision} pageId={pageId} revision={data.revision}
          disabled={dirty || frozen || !blocks.some(block => block.type !== 'SPACER')} />
        <Button disabled={busy || cooling} onClick={exportFile}>
          <Download aria-hidden />{copy.export}
        </Button>
      </div>
      {freshCopy && !name && <p role="status" className="studio-message accent">{copy.newFromTemplate}</p>}
      {feedback && <p role={risk ? 'alert' : 'status'} className={risk ? 'studio-message risk' : 'studio-message accent'}>
        {copy.feedback[feedback]}
      </p>}
      <div className="studio-columns" data-frozen={frozen}>
        <Canvas shop={shop} current={history.current} dispatch={dispatch} frozen={frozen}
          onTemplate={name => request({ kind: 'template', blocks: templateLayout(name) })} />
        <Inspector key={history.current.selected} current={history.current} dispatch={dispatch} frozen={frozen}
          onImage={replacement => setPicker({ replacement })} />
      </div>
      {preview && <StorePreview shop={shop} revision={data.revision} blocks={blocks} onClose={() => setPreview(false)} />}
      {picker && <ArtworkPicker shopCode={props.shopCode} onChoose={chooseImage} onClose={() => setPicker(undefined)} />}
      {center && <TemplateCenter shop={shop} data={data} dirty={dirty} frozen={frozen} onClose={() => setCenter(false)}
        onUse={seed => onSwitch(undefined, false, seed)} />}
      {prompt && <EditorConfirm prompt={prompt} target={confirmationTarget()} uncertain={uncertain}
        onClose={() => setPrompt(undefined)} onConfirm={confirm} />}
    </div>
    </StudioImages.Provider>
  </Dialog>
}
