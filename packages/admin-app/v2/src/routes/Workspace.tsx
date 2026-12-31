/** 运营端权限守卫之后的导航外壳。账号切换立即撤下页面，再核实旧会话注销。 */
import { Fragment, Suspense, useEffect, useRef, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeftRight, LogOut, Store, UserRound } from 'lucide-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import Brand from '../components/Brand'
import Button from '../components/Button'
import { useSession } from '../features/session/state'
import type { Operator } from '../features/session/state'
import { common } from '../i18n/common'
import { sessionService } from '../services/session'
import LoadBoundary from '../components/LoadBoundary'
import { AccessContext } from '../features/session/access'
import PasswordDialog from '../features/session/PasswordDialog'
import { accountCopy } from '../features/session/copy'
import { roleName } from '../i18n/status'
import { demoLabel } from '../pages/login/copy'
import { areas, areaSections } from './areas'
import MobileMenu from './MobileMenu'
import './workspace.css'

/** owner 只能来自已校验 ADMIN 身份的内存会话。 */
interface WorkspaceProps {
  mobile: boolean
  owner: Operator
}

/** 大屏固定导航，窄屏改为横向导航。切店与退出对服务端均为注销。 */
export default function Workspace({ owner, mobile }: WorkspaceProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const leaving = useRef(false)
  const main = useRef<HTMLElement>(null)
  const [password, setPassword] = useState(false)
  // 失效、撤权和退出由传输层与会话层清场。授权加载失败时只保留重试及退出能力。
  const access = useQuery({
    queryKey: ['access'], queryFn: () => sessionService.access(owner),
    refetchOnWindowFocus: true, refetchInterval: 60_000,
  })
  const shop = access.data?.shopName ?? owner.shop
  const visible = areas.filter(area => access.data?.permissions.includes(area.right))
  const first = visible[0]?.path
  const logout = useMutation({
    mutationFn: (id: string) => sessionService.logout(owner, id),
    retry: 0,
    networkMode: 'always',
    onError: (_, id) => {
      // 失败反馈只归属于本次退出，后到的注销结果不能覆盖新的登录。
      const current = useSession.getState()
      if (!current.operator && current.signOutId === id) {
        useSession.setState({ notice: 'unconfirmed' })
      }
    },
  })

  /** 在 React 完成卸载之前锁住两个入口，本机清场不等待网络响应。 */
  function leave(reason: 'switched' | 'signedOut') {
    if (leaving.current) return
    leaving.current = true
    const id = crypto.randomUUID()
    logout.mutate(id)
    navigate('/', { replace: true })
    useSession.getState().leave(owner, reason, id)
  }

  useEffect(() => {
    const area = areas.find(item => item.path === pathname)
    document.title = [area ? common.routes[area.key] : common.app, shop, common.brand].join(' · ')
    main.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [pathname, shop])

  return (
    <div className="workspace">
      <Button className="skip" onClick={() => main.current?.focus()}>{common.skip}</Button>
      {mobile ? <header className="merchant-heading">
        <strong className="shop-name"><Store aria-hidden />{shop}</strong>
        {demoLabel && <span className="badge">{demoLabel}</span>}
        {!access.isSuccess && <Button variant="text" onClick={() => leave('signedOut')}>{common.logout}</Button>}
      </header> : <header className="topbar">
        <Brand />
        <strong className="shop-name"><Store aria-hidden />{shop}</strong>
        {demoLabel && <span className="badge">{demoLabel}</span>}
        <div className="operator">
          {access.isSuccess && <>
            <span>{access.data.shop} · {roleName[access.data.position]} · {access.data.username}</span>
            <Button variant="text" onClick={() => setPassword(true)}>
              <UserRound aria-hidden />{accountCopy.password}
            </Button>
          </>}
        </div>
        <Button variant="text" onClick={() => leave('switched')}>
          <ArrowLeftRight aria-hidden />{common.switchShop}
        </Button>
        <Button variant="text" onClick={() => leave('signedOut')}>
          <LogOut aria-hidden />{common.logout}
        </Button>
      </header>}
      <LoadBoundary query={access}>{data => (
        <AccessContext.Provider value={data}>
          {mobile ? <MobileMenu key={pathname} visible={visible} access={data}
            onPassword={() => setPassword(true)} onLeave={leave} /> : <nav aria-label={common.navigation} className="sidebar">
            {visible.map(({ key, path, icon: Icon }, index) => {
              // 只比较已授权的相邻入口，避免为缺席的业务组显示空标题。
              const section = areaSections[key]
              const previous = visible[index - 1]
              const beginsSection = !previous || areaSections[previous.key] !== section
              return <Fragment key={key}>
                {beginsSection && <span className="nav-section">{common.sections[section]}</span>}
                <NavLink to={path} end><Icon aria-hidden />{common.routes[key]}</NavLink>
              </Fragment>
            })}
          </nav>}
          <main id="main" tabIndex={-1} ref={main}>
            <div className="work-area">
              <Suspense fallback={<p role="status">{common.loading}</p>}>
                <Routes>
                  {visible.map(({ key, path, view: Page }) => <Route key={key} path={path} element={<Page />} />)}
                  <Route path="*" element={first ? <Navigate to={first} replace /> : <p>{common.session.role}</p>} />
                </Routes>
              </Suspense>
            </div>
          </main>
          {password && <PasswordDialog onClose={() => setPassword(false)}
            onChanged={() => useSession.getState().leave(owner, 'changed')} />}
        </AccessContext.Provider>
      )}</LoadBoundary>
    </div>
  )
}
