'use client'
/** 品牌导航。窄屏使用原生按钮控制同一组链接，折叠后焦点回到入口。 */
import { useRef, useState } from 'react'
import { Menu, X, ArrowUpRight } from 'lucide-react'
import { words } from '../site/content'

/** 当前页仅以内部标识比对，菜单与行动按钮用预先解析的本站地址。 */
interface NavigationProps {
  brand: string
  current: string
  sticky: boolean
  home: string
  entries: Array<{ id: string; name: string; url: string }>
  cta?: { name: string; url: string }
}
/** Escape 在菜单展开时关闭，选择站内锚点也收起，避免遮挡正文。 */
export default function Navigation({ brand, current, sticky, home, entries, cta }: NavigationProps) {
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  return (
    <header
      className="brand-header"
      data-sticky={sticky}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <div className="brand-width flex items-center justify-between">
        <a href={home} className="brand-mark">
          <img width="32" height="32" src="/images/brand.png" alt="" />
          {brand}
        </a>
        <button
          className="brand-menu"
          ref={toggle}
          type="button"
          aria-controls="brand-nav"
          aria-expanded={open}
          aria-label={open ? words.close : words.menu}
          onClick={() => setOpen(!open)}
        >
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </button>
        <nav aria-label={words.navigation} id="brand-nav" data-open={open}>
          {entries.map((entry) => (
            <a
              href={entry.url}
              key={entry.id}
              aria-current={current === entry.id ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              {entry.name}
            </a>
          ))}
        </nav>
        {cta && (
          <a className="brand-shortcut" href={cta.url} onClick={() => setOpen(false)}>
            {cta.name}
            <ArrowUpRight aria-hidden />
          </a>
        )}
      </div>
    </header>
  )
}
