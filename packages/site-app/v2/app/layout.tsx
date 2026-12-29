/** 根布局只注入本地公开资源，不把编辑器模块或可执行配置传给站点。 */
import type { ReactNode } from 'react'
import './globals.css'
/** 同一语言、图标和触控视口适用于全部静态路由。 */
interface LayoutProps {
  children: ReactNode
}
/** 通过本地图片提供站点图标。 */
export default function SiteLayout({ children }: LayoutProps) {
  return (
    <html lang="zh-CN">
      <head>
        <link rel="icon" href="/images/brand.png" />
      </head>
      <body>{children}</body>
    </html>
  )
}
