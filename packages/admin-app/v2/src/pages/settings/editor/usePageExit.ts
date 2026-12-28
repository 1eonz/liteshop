/** 拦截编辑期间绕过原生弹窗的浏览器导航。只在仍有内容或请求需要保护时绑定。 */
import { useLayoutEffect, useRef } from 'react'

/** 兼容尚未声明 Navigation API 的 TypeScript DOM 库，只读取同文档跳转和历史位置。 */
interface HistoryNavigation extends EventTarget {
  currentEntry?: { index: number }
}

/** 浏览器在变更地址前发送的导航事件，跨文档导航仍由 beforeunload 接管。 */
interface HistoryDestination extends Event {
  destination?: { sameDocument: boolean; index: number }
}

/** 整页离开由浏览器原生提示，HashRouter 的同文档前进、后退则还原原位置再发起确认。 */
export default function usePageExit(protect: boolean, busy: boolean, ask: () => void) {
  const pending = useRef<number>()
  const approved = useRef(false)
  // 弹窗状态变化时只更新回调，原位置必须一直指向进入防护时的地址。
  const current = useRef({ busy, ask })
  useLayoutEffect(() => { current.current = { busy, ask } })
  useLayoutEffect(() => {
    if (!protect) return
    const original = window.location.href
    const state = window.history.state
    const index = state?.idx
    const navigation = (window as Window & { navigation?: HistoryNavigation }).navigation

    /** 支持 Navigation API 时在路由卸载之前阻止同文档跳转，确认后按原来的前进或后退距离继续。 */
    function preventNavigation(event: HistoryDestination) {
      if (approved.current || !event.cancelable || !event.destination?.sameDocument) return
      if (event.destination.index === navigation?.currentEntry?.index) return
      event.preventDefault()
      if (current.current.busy) return
      const from = navigation?.currentEntry?.index ?? -1
      const to = event.destination.index
      pending.current = from >= 0 && to >= 0 ? to - from : 0
      current.current.ask()
    }

    /** 由浏览器负责刷新、关页或跨文档导航前的确认，草稿不写入缓存。 */
    function guard(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }

    /** 在路由收到 popstate 前还原历史游标，避免卸载画布。未带索引的手改地址退回当前入口。 */
    function recover(event: PopStateEvent) {
      if (approved.current || window.location.href === original) return
      event.stopImmediatePropagation()
      const target = event.state?.idx
      const delta = Number.isInteger(index) && Number.isInteger(target) ? target - index : 0
      if (delta) window.history.go(-delta)
      else window.history.replaceState(state, '', original)
      if (current.current.busy) return
      pending.current = delta
      current.current.ask()
    }

    window.addEventListener('beforeunload', guard)
    navigation?.addEventListener('navigate', preventNavigation)
    window.addEventListener('popstate', recover, true)
    return () => {
      window.removeEventListener('beforeunload', guard)
      navigation?.removeEventListener('navigate', preventNavigation)
      window.removeEventListener('popstate', recover, true)
    }
  }, [protect])

  /** 已确认的同文档导航恢复原先方向；没有可信历史索引时仅关闭编辑器。 */
  function proceed() {
    const delta = pending.current
    if (!delta) return
    approved.current = true
    window.history.go(delta)
  }

  return proceed
}
