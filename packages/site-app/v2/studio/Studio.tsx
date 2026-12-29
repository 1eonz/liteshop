/** 编辑器根组件只协调页面、区块、撤销及 I/O。画布和属性通过内部 ID 共享当前选择。 */
import { useState, useRef, type ReactNode } from 'react'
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
  Copy,
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  PackageCheck,
} from 'lucide-react'
import { sections, type WebPage, type SiteBlock } from '../src/site/schema'
import { useDraft } from './useDraft'
import { siteService } from './service'
import Canvas from './Canvas'
import Properties from './Properties'
import { change, travel, move, key, createBlock, createPage, type Frame } from './model'
import { words, names } from './words'

/** 仅使用图标的操作必须同时给出悬浮提示、名称和禁用原因对应的可操作状态。 */
interface ToolProps {
  title: string
  children: ReactNode
  disabled?: boolean
  action: () => void
  pressed?: boolean
}
/** 工具栏图标动作不触发表单默认提交。 */
function Tool({ title, children, disabled, action, pressed }: ToolProps) {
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
/** 首次无法读取配置时仅允许重读，不用空模板覆盖损坏或正在恢复的文件。 */
export default function Studio() {
  const draft = useDraft()
  const { history, busy, dirty, invalid, setHistory } = draft
  const [mode, setMode] = useState<'global' | 'page' | 'content'>('content')
  const [preview, setPreview] = useState(false)
  const [mobile, setMobile] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  if (!history)
    return (
      <div className="studio-loading">
        <strong>{busy ? words.busy : draft.message}</strong>
        <button disabled={busy} onClick={draft.reload}>
          {words.load}
        </button>
      </div>
    )
  const { current } = history
  const { site, selected } = current
  const pi = site.pages.findIndex((p) => p.id === current.page)
  const page = site.pages[pi]
  const bi = page.blocks.findIndex((b) => b.id === selected)
  const block = page.blocks[bi]
  const max = page.blocks.length >= 24
  const blocked = busy || preview
  /** 只修改克隆出来的帧，每个用户动作都有独立的撤销记录。 */
  function edit(apply: (next: Frame, p: WebPage, b: SiteBlock) => void) {
    if (blocked || !history) return
    draft.setMessage('')
    setHistory(
      change(history, (next) => {
        const p = next.site.pages[pi]
        apply(next, p, p.blocks[bi])
      }),
    )
  }
  /** 重新选择不加入历史，避免选中操作挤占真正编辑的撤销额度。 */
  function choose(p: WebPage, id = p.blocks[0].id) {
    if (busy || !history) return
    setHistory({ ...history, current: { site, page: p.id, selected: id } })
    setMode('content')
  }
  /** 新区块落在当前选择之后，复制时使用新 ID，保留原有链接及锚点。 */
  function add(value: SiteBlock) {
    if (max) return
    edit((frame, p) => {
      p.blocks.splice(bi + 1, 0, value)
      frame.selected = value.id
    })
    setMode('content')
  }
  /** 主页不能删除。已有链接引用目标页时保留当前草稿，待使用者显式移除链接。 */
  function removePage() {
    const links = [
      site.navbar.cta,
      ...site.footer.links,
      ...site.pages.filter((p) => p.id !== page.id).flatMap((p) => p.blocks.flatMap((b) => b.links)),
    ]
    if (links.some((link) => link?.page === page.id)) {
      draft.setMessage(words.invalidOperation)
      return
    }
    if (site.home === page.id || site.pages.length <= 2 || !window.confirm(words.confirmDelete)) return
    edit((frame) => {
      frame.site.pages.splice(pi, 1)
      const first = frame.site.pages[0]
      frame.page = first.id
      frame.selected = first.blocks[0].id
    })
  }
  return (
    <div className="studio" data-preview={preview}>
      <header className="studio-toolbar">
        <strong>{words.title}</strong>
        <div className="studio-tools">
          <Tool
            title={words.undo}
            disabled={blocked || !history.past.length}
            action={() => setHistory(travel(history))}
          >
            <Undo2 />
          </Tool>
          <Tool
            title={words.redo}
            disabled={blocked || !history.future.length}
            action={() => setHistory(travel(history, true))}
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
          <button disabled={blocked || !!invalid || !dirty} onClick={draft.save}>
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
          {page.name} · {busy ? words.busy : dirty ? words.dirty : words.saved}
        </span>
        <span>{invalid || draft.message}</span>
      </div>
      <div className="studio-body">
        {!preview && (
          <fieldset className="studio-side" disabled={busy}>
            <h2>{words.page}</h2>
            <select
              aria-label={words.page}
              value={page.id}
              onChange={(e) => choose(site.pages.find((p) => p.id === e.target.value)!)}
            >
              {site.pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.id === site.home && p.name !== words.home ? ' · ' + words.home : ''}
                </option>
              ))}
            </select>
            <div className="studio-tools">
              <Tool
                title={words.add + words.page}
                disabled={site.pages.length >= 12}
                action={() => {
                  const fresh = createPage()
                  edit((next) => {
                    next.site.pages.push(fresh)
                    next.page = fresh.id
                    next.selected = fresh.blocks[0].id
                  })
                  setMode('page')
                }}
              >
                <Plus />
              </Tool>
              <Tool
                title={words.up + words.page}
                disabled={pi === 0}
                action={() => edit((next) => move(next.site.pages, pi, -1))}
              >
                <ArrowUp />
              </Tool>
              <Tool
                title={words.down + words.page}
                disabled={pi === site.pages.length - 1}
                action={() => edit((next) => move(next.site.pages, pi, 1))}
              >
                <ArrowDown />
              </Tool>
              <Tool
                title={words.remove + words.page}
                disabled={page.id === site.home || site.pages.length <= 2}
                action={removePage}
              >
                <Trash2 />
              </Tool>
            </div>
            <h2>{words.blocks}</h2>
            <div className="studio-outline">
              {page.blocks.map((b, i) => (
                <button key={b.id} aria-pressed={bi === i} onClick={() => choose(page, b.id)}>
                  {i + 1} · {names[b.type]}
                </button>
              ))}
            </div>
            <div className="studio-tools">
              <Tool
                title={words.up}
                disabled={bi === 0}
                action={() => edit((_, p) => move(p.blocks, bi, -1))}
              >
                <ArrowUp />
              </Tool>
              <Tool
                title={words.down}
                disabled={bi === page.blocks.length - 1}
                action={() => edit((_, p) => move(p.blocks, bi, 1))}
              >
                <ArrowDown />
              </Tool>
              <Tool
                title={words.duplicate}
                disabled={max}
                action={() => add({ ...structuredClone(block), id: key() })}
              >
                <Copy />
              </Tool>
              <Tool
                title={words.removeBlock}
                disabled={page.blocks.length === 1}
                action={() =>
                  edit((next, p) => {
                    p.blocks.splice(bi, 1)
                    next.selected = p.blocks[Math.min(bi, p.blocks.length - 1)].id
                  })
                }
              >
                <Trash2 />
              </Tool>
            </div>
            <h2>{words.components}</h2>
            <div className="studio-palette">
              {sections.map((type) => (
                <button key={type} disabled={max} onClick={() => add(createBlock(type))}>
                  {names[type]}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <div className="studio-viewport">
          {invalid ? (
            <p role="alert">{invalid}</p>
          ) : (
            <Canvas
              site={site}
              page={page}
              preview={preview}
              selected={selected}
              mobile={mobile}
              onSelect={(id) => choose(page, id)}
              onPage={(id) => choose(site.pages.find((p) => p.id === id)!)}
            />
          )}
        </div>
        {!preview && (
          <fieldset className="studio-side" disabled={busy}>
            <div className="studio-tools">
              {(['content', 'page', 'global'] as const).map((item) => (
                <button key={item} aria-pressed={mode === item} onClick={() => setMode(item)}>
                  {words[item]}
                </button>
              ))}
            </div>
            <Properties
              site={site}
              page={page}
              block={block}
              mode={mode}
              patch={(value) => edit((next) => Object.assign(next.site, value))}
              patchPage={(value) => edit((_, p) => Object.assign(p, value))}
              patchBlock={(value) => edit((_, __, b) => Object.assign(b, value))}
            />
          </fieldset>
        )}
      </div>
    </div>
  )
}
