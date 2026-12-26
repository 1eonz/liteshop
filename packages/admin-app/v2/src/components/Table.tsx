/** 保留原生表格语义，窄屏下只在表格本身横向滚动。 */
import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { common } from '../i18n/common'
import Button from './Button'

/** 标题供读屏及可滚动区域使用，表头与单元格保持业务自有结构。 */
interface TableProps {
  label: string
  actionColumn?: boolean
  children: ReactNode
}

/** 表格滚动区可通过键盘进入，焦点不会依赖鼠标悬浮。 */
export default function Table({ label, children, actionColumn }: TableProps) {
  const container = useRef<HTMLDivElement>(null)
  const id = useId()
  const [overflow, setOverflow] = useState(false)
  const [atEnd, setAtEnd] = useState(false)
  const target = actionColumn ? common.showActions : common.lastColumn

  /** 表格滚到末尾后保留回到首列的入口，同时支持触摸和默认方向键滚动。 */
  function jump() {
    const element = container.current
    if (element) element.scrollLeft = atEnd ? 0 : element.scrollWidth
  }

  useLayoutEffect(() => {
    const element = container.current
    if (!element) return

    /** 允许小数像素舍入误差，数据变化或字体放大时重新判断列是否溢出。 */
    function update() {
      if (!element) return
      const max = element.scrollWidth - element.clientWidth
      setOverflow(max > 1)
      setAtEnd(element.scrollLeft >= max - 1)
    }

    const observer = new ResizeObserver(update)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    element.addEventListener('scroll', update, { passive: true })
    update()
    return () => {
      element.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [])

  return (
    <>
      {overflow && (
        <div className="table-guide">
          <span id={id + '-hint'} className="muted">{common.scrollColumns}</span>
          <Button variant="text" onClick={jump} aria-controls={id}>
            {atEnd ? common.firstColumn : target}
          </Button>
        </div>
      )}
      <div id={id} ref={container} className="table-scroll" role="region" aria-label={label}
        aria-describedby={overflow ? id + '-hint' : undefined} tabIndex={0}>
        <table>
          <caption className="sr-only">{label}</caption>
          {children}
        </table>
      </div>
    </>
  )
}
