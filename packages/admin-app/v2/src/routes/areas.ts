/** 六个工作区的固定入口、图标和懒加载边界，路由仅携带公开枚举筛选。 */
import { lazy } from 'react'
import { Boxes, ClipboardList, Headset, LayoutDashboard, ScrollText, Store } from 'lucide-react'

export const areas = [
  { key: 'overview', path: '/', icon: LayoutDashboard, view: lazy(() => import('../pages/overview')) },
  { key: 'settings', path: '/settings', icon: Store, view: lazy(() => import('../pages/settings')) },
  { key: 'products', path: '/products', icon: Boxes, view: lazy(() => import('../pages/products')) },
  { key: 'orders', path: '/orders', icon: ClipboardList, view: lazy(() => import('../pages/orders')) },
  { key: 'tickets', path: '/tickets', icon: Headset, view: lazy(() => import('../pages/tickets')) },
  { key: 'audit', path: '/audit', icon: ScrollText, view: lazy(() => import('../pages/audit')) },
] as const

/** 概览只传递受契约支持的筛选条件，订单引用由当前弹窗在内存内持有。 */
export const destinations = {
  orders: '/orders?status=PAID',
  tickets: '/tickets?status=OPEN',
  products: '/products',
} as const
