'use client'
/** 局部交互只维护展示状态。访客咨询草稿不写本地存储，不请求或伪造第三方回执。 */
import { useId, useRef, useState } from 'react'
import { Copy, Plus } from 'lucide-react'
import type { Cell } from '../site/schema'
import { words } from '../site/content'

/** 商家配置的问答或套餐列表。 */
interface EntryProps {
  items: Cell[]
}
/** 搜索只匹配纯文本，展开和键盘行为由浏览器原生 details 控件提供。 */
export function Questions({ items }: EntryProps) {
  const [text, setText] = useState('')
  const matched = items.filter((i) => (i.title + i.body).toLowerCase().includes(text.trim().toLowerCase()))
  return (
    <div className="brand-faq">
      {items.length > 4 && (
        <input
          type="search"
          aria-label={words.faqSearch}
          placeholder={words.faqSearch}
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
        />
      )}
      {!matched.length && <p role="status">{words.noResults}</p>}
      {matched.map((item) => (
        <details key={items.indexOf(item)}>
          <summary>
            {item.title}
            <Plus aria-hidden />
          </summary>
          <p>{item.body}</p>
        </details>
      ))}
    </div>
  )
}
/** 只有每项均提供年价时显示周期开关，禁止靠月价乘法推断年价。 */
export function Prices({ items }: EntryProps) {
  const [annual, setAnnual] = useState(false)
  const both = items.every((i) => i.annual && i.value)
  return (
    <div>
      {both && (
        <div role="group" aria-label={words.cycle} className="brand-period">
          {[words.month, words.year].map((label, index) => (
            <button
              type="button"
              key={label}
              aria-pressed={annual === Boolean(index)}
              onClick={() => setAnnual(Boolean(index))}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="brand-collection" data-columns="3">
        {items.map((i, index) => (
          <article key={index}>
            <h3>{i.title}</h3>
            <strong>{annual && both ? i.annual : i.value}</strong>
            <p>{i.body}</p>
          </article>
        ))}
      </div>
    </div>
  )
}
/** 用户主动复制，剪贴板不可用时保留手动复制区域。表单不具名，禁用 JS 时不能把数据写进 URL。 */
export function Contact() {
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const topic = useRef<HTMLTextAreaElement>(null)
  const feedbackId = useId()
  const serial = useRef(0)
  const draft = [name.trim(), message.trim()].filter(Boolean).join('\n')
  /** 修改后立即撤销过期提示，使迟到的剪贴板结果不关联新内容。 */
  function clear() {
    serial.current++
    setNotice('')
  }
  /** 等待受浏览器权限控制的剪贴板，读取失败时不清空任何输入。 */
  async function copy() {
    if (locked.current) return
    if (!message.trim()) {
      setNotice(words.required)
      topic.current?.focus()
      return
    }
    // 编辑会使旧提示过期，但不能让第二次剪贴板写入越过尚未完成的第一次。
    locked.current = true
    const request = ++serial.current
    setNotice('')
    setBusy(true)
    try {
      await navigator.clipboard.writeText(draft)
      if (request === serial.current) setNotice(words.copied)
    } catch {
      if (request === serial.current) setNotice(words.copyFail)
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  return (
    <form
      className="brand-contact"
      onSubmit={(event) => {
        event.preventDefault()
        void copy()
      }}
    >
      <label>
        {words.name}
        <input
          maxLength={36}
          value={name}
          onChange={(e) => {
            clear()
            setName(e.currentTarget.value)
          }}
        />
      </label>
      <label>
        {words.topic}
        <textarea
          ref={topic}
          aria-invalid={notice === words.required}
          aria-describedby={feedbackId}
          maxLength={500}
          rows={4}
          required
          value={message}
          onChange={(e) => {
            clear()
            setMessage(e.currentTarget.value)
          }}
        />
      </label>
      <p>{words.privacy}</p>
      <button type="submit" className="brand-action" disabled={busy} aria-busy={busy}>
        <Copy aria-hidden />
        {busy ? words.copying : words.copy}
      </button>
      <p id={feedbackId} role="status">
        {notice}
      </p>
      {notice === words.copyFail && (
        <textarea aria-label={words.note} readOnly value={draft} onFocus={(e) => e.target.select()} />
      )}
    </form>
  )
}
