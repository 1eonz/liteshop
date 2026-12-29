/** 编辑器通用字段仅转换控件值，项目合法性由统一规则核验。 */
import type { Action, Project } from '../src/site/schema'
import { words } from './words'
import { Plus, Trash2 } from 'lucide-react'
/** 标准文本字段支持多行内容。 */
interface FieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  multiple?: boolean
}
/** 保留正在输入的原文，避免中文输入法组词时被自动截断。 */
export function Field({ label, value, onChange, multiple }: FieldProps) {
  return (
    <label>
      {label}
      {multiple ? (
        <textarea rows={3} value={value} onChange={(e) => onChange(e.currentTarget.value)} />
      ) : (
        <input value={value} onChange={(e) => onChange(e.currentTarget.value)} />
      )}
    </label>
  )
}
/** 所有样式选择通过明确枚举生成，禁止直接设置 CSS。 */
interface ChoiceProps<T extends string> {
  label: string
  value: T
  items: ReadonlyArray<T>
  labels?: Record<T, string>
  onChange: (value: T) => void
}
/** 选项保留调用方的字面量联合类型。 */
export function Choice<T extends string>({ label, value, items, labels, onChange }: ChoiceProps<T>) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.currentTarget.value as T)}>
        {items.map((item) => (
          <option key={item} value={item}>
            {labels?.[item] ?? item}
          </option>
        ))}
      </select>
    </label>
  )
}
/** 二值控件保持原生键盘语义。 */
interface CheckProps {
  label: string
  value: boolean
  onChange: (checked: boolean) => void
}
/** 支持全局动画、导航吸顶和页面允许索引开关。 */
export function Check({ label, value, onChange }: CheckProps) {
  return (
    <label className="studio-check">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.currentTarget.checked)} />
      {label}
    </label>
  )
}
/** 顶部、页脚和正文共用站内链接编辑器。 */
interface LinksProps {
  site: Project
  entries: Action[]
  limit: number
  onChange: (entries: Action[]) => void
}
/** 切换页面时清掉旧锚点。已删除的目标显示错误提示，并允许修复。 */
export function Links({ site, entries, limit, onChange }: LinksProps) {
  return (
    <section>
      <h3>{words.links}</h3>
      {entries.map((entry, index) => {
        const target = site.pages.find((p) => p.id === entry.page)
        const next = (value: Action) => onChange(entries.map((x, i) => (i === index ? value : x)))
        return (
          <fieldset key={index}>
            <Field label={words.label} value={entry.label} onChange={(label) => next({ ...entry, label })} />
            <label>
              {words.page}
              <select
                value={entry.page}
                onChange={(e) => next({ label: entry.label, page: e.currentTarget.value })}
              >
                {site.pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {words.anchor}
              <select
                value={entry.anchor ?? ''}
                onChange={(e) => next({ ...entry, anchor: e.currentTarget.value || undefined })}
              >
                <option value="">{words.none}</option>
                {target?.blocks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title || b.type}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => onChange(entries.filter((_, i) => i !== index))}>
              <Trash2 />
              {words.removeLink}
            </button>
          </fieldset>
        )
      })}
      <button
        disabled={entries.length >= limit}
        onClick={() => onChange([...entries, { label: words.newAction, page: site.home }])}
      >
        <Plus />
        {words.add}
      </button>
    </section>
  )
}
