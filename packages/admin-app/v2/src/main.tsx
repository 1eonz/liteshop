/** 新版运营台入口。全程共用一个 QueryClient，身份变化即同步清空其缓存。 */
import { StrictMode, useEffect, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HashRouter } from 'react-router-dom'
import LoginPage from './pages/login'
import { useSession } from './features/session/state'
import { common } from './i18n/common'
import Workspace from './routes/Workspace'
import { isMobileEntry } from './routes/mobile'
import './styles/base.css'
import './routes/mobile.css'

/** 返回原入口或地址栏切换时同步路由基址。仅变更子页面不重建登录状态。 */
function watchEntry(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** 刷新和返回均由入口路径识别布局，不依赖浏览器宽度或本地持久化。 */
function phoneEntry() {
  return isMobileEntry(window.location.hash)
}

/** 刷新时没有缓存身份，只有登录成功才会加载受保护的路由。 */
function Application() {
  const mobile = useSyncExternalStore(watchEntry, phoneEntry)
  const owner = useSession(state => state.operator)
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      // 关闭自动提交及网络恢复后的隐式请求，避免把未知结果直接重放。
      queries: { retry: 0, gcTime: 0, networkMode: 'always', refetchOnWindowFocus: false },
      mutations: { retry: 0, gcTime: 0, networkMode: 'always' },
    },
  }))

  useEffect(() => {
    if (!owner) {
      document.title = common.brand + ' · ' + (mobile ? common.mobile.app : common.app)
      return
    }

    /** 后台标签恢复时浏览器可能推迟计时器，重新检查绝对失效时间。 */
    function check() {
      if (owner && Date.parse(owner.session.expiresAt) <= Date.now()) {
        useSession.getState().leave(owner, 'expired')
      }
    }

    const timer = window.setTimeout(check, Math.max(0, Date.parse(owner.session.expiresAt) - Date.now()))
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
    }
  }, [owner, mobile])

  // 注销或会话失效时同步丢弃查询与写入结果，旧响应由请求层按身份再次拦截。
  useEffect(() => useSession.subscribe((state, previous) => {
    if (previous.operator !== state.operator) client.clear()
  }), [client])

  return (
    <QueryClientProvider client={client}>
      <HashRouter basename={mobile ? '/mobile' : '/'}>
        <div className={mobile ? 'merchant-phone' : undefined}>
          {owner ? <Workspace owner={owner} mobile={mobile} /> : <LoginPage mobile={mobile} />}
        </div>
      </HashRouter>
    </QueryClientProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><Application /></StrictMode>,
)
