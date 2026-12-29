/** 画布使用隔离的视口 和官网原渲染器。用户输入始终通过 React 文字节点显示。 */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { WebPage, Project } from '../src/site/schema'
import { href } from '../src/site/schema'
import Website from '../src/components/Website'
import css from '../app/globals.css?inline'
import { words } from './words'

/** 页面切换委托给编辑器，画布中的站内链接不能把编辑器本身导航走。 */
interface CanvasProps {
  site: Project
  page: WebPage
  selected: string
  preview: boolean
  mobile: boolean
  onSelect: (id: string) => void
  onPage: (id: string) => void
}
/** 编辑时点击任意区块选中；预览时正常操作链接、FAQ 与输入框。 */
export default function Canvas({ site, page, selected, preview, mobile, onSelect, onPage }: CanvasProps) {
  const [doc, setDoc] = useState<Document | null>(null)
  useEffect(() => {
    if (!doc) return
    const node = doc.getElementById('block-' + selected)
    if (!preview && node) {
      node.setAttribute('data-selected', 'true')
      node.scrollIntoView({ block: 'nearest' })
      return () => node.removeAttribute('data-selected')
    }
  }, [doc, selected, preview, page.id])
  return (
    <iframe
      title={words.canvas}
      className={mobile ? 'small' : ''}
      onLoad={(event) => setDoc(event.currentTarget.contentDocument)}
      srcDoc={'<!doctype html><html lang="zh-CN"><head><title>栖和</title></head><body></body></html>'}
    >
      {doc &&
        createPortal(
          <>
            <style>
              {css +
                ' [data-selected=true]{outline:var(--size-focus) solid var(--color-accent);outline-offset:calc(-1 * var(--size-focus))}'}
            </style>
            <div
              onClickCapture={(event) => {
                const element = event.target as HTMLElement
                const block = element.closest<HTMLElement>('[id^="block-"]')
                if (!preview && block) {
                  event.preventDefault()
                  event.stopPropagation()
                  onSelect(block.id.slice(6))
                  return
                }
                const link = element.closest('a')
                if (!link) return
                event.preventDefault()
                const [path, hash] = link.getAttribute('href')!.split('#')
                const dest = site.pages.find((p) => href(site, { page: p.id }) === path)
                if (dest && dest !== page) onPage(dest.id)
                requestAnimationFrame(() => doc.getElementById(hash || 'brand-top')?.scrollIntoView())
              }}
            >
              <Website key={page.id} site={site} page={page} preview />
            </div>
          </>,
          doc.body,
        )}
    </iframe>
  )
}
