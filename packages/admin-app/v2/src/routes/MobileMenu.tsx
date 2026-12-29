/** 手机底栏和门店菜单共享本次权限过滤后的路由。切页仅发导航事件，账户操作交由工作区执行。 */
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { ArrowLeftRight, LayoutGrid, LogOut, UserRound } from 'lucide-react'
import type { AccessResponse } from '@liteshop/shared-types'
import Dialog from '../components/Dialog'
import Button from '../components/Button'
import { common } from '../i18n/common'
import { roleName } from '../i18n/status'
import { accountCopy } from '../features/session/copy'
import type { areas } from './areas'
import { mobileAreas } from './mobile'

/** 已确认的运营身份仅用于展示，不在移动端另存授权快照。 */
interface MobileMenuProps {
  visible: readonly (typeof areas)[number][]
  access: AccessResponse
  onPassword: () => void
  onLeave: (reason: 'switched' | 'signedOut') => void
}

/** 详情、改密和导航互斥。原生对话框负责 Esc、焦点回收与遮挡操作。 */
export default function MobileMenu({ visible, access, onPassword, onLeave }: MobileMenuProps) {
  const [open, setOpen] = useState(false)
  return <>
    <nav className="merchant-tabs" aria-label={common.navigation}>
      {mobileAreas(visible).map(({ key, path, icon: Icon }) => (
        <NavLink key={key} to={path} end aria-label={common.routes[key]}>
          <Icon aria-hidden />{common.mobile.labels[key as keyof typeof common.mobile.labels] ?? common.routes[key]}
        </NavLink>
      ))}
      <button type="button" aria-expanded={open} onClick={() => setOpen(true)}>
        <LayoutGrid aria-hidden />{common.mobile.menu}
      </button>
    </nav>
    {open && <Dialog title={access.shopName} onClose={() => setOpen(false)}>
      <p className="muted">{access.shop} · {roleName[access.position]} · {access.username}</p>
      <nav className="merchant-sections" aria-label={common.mobile.menu}>
        {visible.map(({ key, path, icon: Icon }) => (
          <NavLink key={key} to={path} end onClick={() => setOpen(false)}>
            <Icon aria-hidden />{common.routes[key]}
          </NavLink>
        ))}
      </nav>
      <Button onClick={() => { setOpen(false); onPassword() }}>
        <UserRound aria-hidden />{accountCopy.password}
      </Button>
      <Button onClick={() => onLeave('switched')}><ArrowLeftRight aria-hidden />{common.switchShop}</Button>
      <Button variant="outline-danger" onClick={() => onLeave('signedOut')}><LogOut aria-hidden />{common.logout}</Button>
    </Dialog>}
  </>
}
