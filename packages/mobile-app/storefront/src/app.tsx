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
  const privateEnd = useBuyer((state) => state.access?.privateEnabled ? state.access.privateUntil : undefined);
  const otcEnd = useBuyer((state) => state.access?.otcEnabled ? state.access.otcUntil : undefined);
  useEffect(() => {
    const end = Math.min(...[sessionEnd, passEnd, privateEnd, otcEnd].map((at) => at ? Date.parse(at) : Infinity));
    if (end === Infinity) return;
    let timer: ReturnType<typeof setTimeout>;
    /** 长期资质可能超过平台单次定时上限，按天复算剩余毫秒，不能溢出成零延迟循环。 */
    function scheduleExpiry() {
      const remaining = end - Date.now();
      if (!(remaining > 0)) {
        expireCredentials();
        return;
      }
      timer = setTimeout(scheduleExpiry, Math.min(remaining, 86400000));
    }
    scheduleExpiry();
    return () => clearTimeout(timer);
  }, [sessionEnd, passEnd, privateEnd, otcEnd]);

  useDidShow(() => {
    // 应用恢复时只负责收回过期身份。前台页面核对门店后自行恢复查询，避免唤醒整条页面栈。
    expireCredentials();
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
