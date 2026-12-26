/** 根组件由 Taro 持有页面栈，业务不替换原生导航或重复绘制 tabBar。 */
import type { PropsWithChildren } from 'react';
import './theme/tokens.css';
import './app.css';

export default function Storefront({ children }: PropsWithChildren) {
  return children;
}
