/** 各工作区的权限、固定入口、图标和懒加载边界，路由仅携带公开枚举筛选。 */
import { lazy } from 'react'
import { Boxes, ClipboardList, Users, Truck, BookOpen, Wallet, Headset, LayoutDashboard, ScrollText, Store } from 'lucide-react'

export const areas = [
  { key: 'overview', right: 'SUMMARY', path: '/', icon: LayoutDashboard, view: lazy(() => import('../pages/overview')) },
  { key: 'settings', right: 'SETTINGS', path: '/settings', icon: Store, view: lazy(() => import('../pages/settings')) },
  { key: 'products', right: 'CATALOG', path: '/products', icon: Boxes, view: lazy(() => import('../pages/products')) },
  { key: 'orders', right: 'ORDERS', path: '/orders', icon: ClipboardList, view: lazy(() => import('../pages/orders')) },
  { key: 'tickets', right: 'SERVICE', path: '/tickets', icon: Headset, view: lazy(() => import('../pages/tickets')) },
  { key: 'ledger', right: 'INVENTORY', path: '/ledger', icon: BookOpen, view: lazy(() => import('../pages/ledger')) },
  { key: 'freight', right: 'FREIGHT', path: '/freight', icon: Truck, view: lazy(() => import('../pages/freight')) },
  { key: 'funds', right: 'RECONCILE', path: '/funds', icon: Wallet, view: lazy(() => import('../pages/funds')) },
  { key: 'team', right: 'TEAM', path: '/team', icon: Users, view: lazy(() => import('../pages/team')) },
  { key: 'audit', right: 'AUDIT', path: '/audit', icon: ScrollText, view: lazy(() => import('../pages/audit')) },
] as const

/** 侧栏按原有入口顺序分组，缺少某岗权限时仍以首个获权页为默认入口。 */
export const areaSections = {
  overview: 'operation', settings: 'operation', products: 'operation',
  orders: 'trade', tickets: 'trade', ledger: 'trade', freight: 'trade', funds: 'trade',
  team: 'system', audit: 'system',
} as const satisfies Record<(typeof areas)[number]['key'], string>

/** 概览只传递受契约支持的筛选条件，订单引用由当前弹窗在内存内持有。 */
export const destinations = {
  orders: '/orders?status=PAID',
  tickets: '/tickets?status=OPEN',
  products: '/products',
} as const
