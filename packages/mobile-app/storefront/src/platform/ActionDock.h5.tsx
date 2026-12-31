/** Taro H5 把导航放在滚动页外。测量实际占用高度，在同一视口内把购买操作放在导航上方。 */
import { useLayoutEffect, useRef } from 'react';
import type { ActionDockProps } from './ActionDock';

/** 每一页单独预留滚动与键盘焦点空间，切换到详情或确认单时不会继承购物车的导航高度。 */
export default function ActionDock({ children, tab }: ActionDockProps) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const slot = host.current;
    const bar = slot?.firstElementChild;
    const page = slot?.closest<HTMLElement>('.taro_page');
    if (!slot || !(bar instanceof HTMLElement) || !page) return;
    const nav = tab ? page.closest('.taro-tabbar__container')?.querySelector('.taro-tabbar__tabbar-bottom') : undefined;
    const previousPadding = page.style.scrollPaddingBottom;

    /** 读取后统一写入。导航高度已含底部安全区，滚动页本身的可用高度已扣除导航。 */
    function measure() {
      if (!slot || !(bar instanceof HTMLElement) || !page) return;
      const height = bar.getBoundingClientRect().height;
      const tabHeight = nav?.getBoundingClientRect().height ?? 0;
      if (!height) return;
      bar.style.bottom = tabHeight + 'px';
      slot.style.height = height + 'px';
      page.style.scrollPaddingBottom = 'calc(' + height + 'px + var(--spacing-2))';
    }

    // 只观察被固定的栏和导航，不观察正文占位，避免自触发循环。旧浏览器至少跟随窗口变化。
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined;
    // 安全区位于 padding 中，只观察内容盒会漏掉设备旋转后的内边距变化。
    observer?.observe(bar, { box: 'border-box' });
    if (nav) observer?.observe(nav, { box: 'border-box' });
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      page.style.scrollPaddingBottom = previousPadding;
    };
  }, [tab]);
  return (
    <div ref={host}>
      <div className={tab ? 'shop-bar' : 'shop-bar shop-bar--safe'}>{children}</div>
    </div>
  );
}
