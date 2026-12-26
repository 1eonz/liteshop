/** 根组件由 Taro 持有页面栈，业务不替换原生导航或重复绘制 tabBar。 */
import type { PropsWithChildren } from 'react';
import { useEffect } from 'react';
import { useDidShow } from '@tarojs/taro';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './api/query';
import { expireCredentials, useBuyer } from './store/session';
import '@liteshop/shared-tokens/tokens.css';
import './app.css';
import './components/controls.css';

/** 按最早的凭据到期时间清理授权。小程序静置时计时器可能暂停，回到前台还需立即复核。 */
export default function Storefront({ children }: PropsWithChildren) {
  const sessionEnd = useBuyer((state) => state.session?.expiresAt);
  const passEnd = useBuyer((state) => state.pass?.expiresAt);
  useEffect(() => {
    const end = Math.min(sessionEnd ? Date.parse(sessionEnd) : Infinity, passEnd ? Date.parse(passEnd) : Infinity);
    if (end === Infinity) return;
    const timer = setTimeout(() => expireCredentials(), Math.max(0, end - Date.now()));
    return () => clearTimeout(timer);
  }, [sessionEnd, passEnd]);

  useDidShow(() => {
    // 应用恢复时只负责收回过期身份。前台页面核对门店后自行恢复查询，避免唤醒整条页面栈。
    expireCredentials();
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
