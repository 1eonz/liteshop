/** 浏览器抽屉使用系统模态语义，保留 Taro 路由页的滚动位置，支持键盘操作与焦点回收。 */
import { useLayoutEffect, useRef, type KeyboardEvent, type PropsWithChildren } from 'react';
import ShopButton from '../components/ShopButton';
import { feedback } from '../words/feedback';
import type { BottomDrawerProps } from './BottomDrawer';
import './drawer.css';
import './drawer.h5.css';

/** 浏览器锁定实际滚动的路由页，无需在页面根节点额外插入元素。 */
export function DrawerPage({ children }: PropsWithChildren) {
  return <>{children}</>;
}

/** 抽屉只包含可按按钮，滚动区也可独立聚焦以便用方向键、翻页键阅读长说明。 */
function focusTargets(dialog: HTMLDialogElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled),[tabindex="0"]'))
    .filter((element) => element.getClientRects().length > 0);
}

/** 显式处理首尾 Tab 循环。系统对话框屏蔽页面其余控件，旧浏览器仍可用关闭键和遮罩离开。 */
export default function BottomDrawer({ title, onClose, scrollTo, children }: BottomDrawerProps) {
  const element = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);

  /** 只在按键意图明确时拦截。普通回车、空格和方向键交给原生控件处理。 */
  function handleKey(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const all = focusTargets(event.currentTarget);
    const first = all[0];
    const last = all[all.length - 1];
    const current = document.activeElement;
    if (current !== (event.shiftKey ? first : last) && current !== event.currentTarget) return;
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }

  useLayoutEffect(() => {
    const dialog = element.current;
    if (!dialog) return;
    const page = dialog.closest<HTMLElement>('.taro_page') ?? document.documentElement;
    const position = page.scrollTop;
    const overflow = page.style.overflowY;
    const origin = document.activeElement;
    page.style.overflowY = 'hidden';
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else {
      // 兼容较早的移动浏览器。模态层缺少原生顶层能力时，由本层提供遮罩与覆盖顺序。
      dialog.classList.add('bottom-drawer-host--fallback');
      dialog.setAttribute('open', '');
    }
    focusTargets(dialog)[0]?.focus({ preventScroll: true });

    // 登录表单、等待态和购买按钮会相互替换，原控件卸载或被禁用后浏览器会把焦点交给 body。
    // 保持焦点在可键盘滚动的列表中，继续按 Esc、Tab 或翻页键都不需要重新寻找抽屉。
    const observer = new MutationObserver(() => {
      if (!dialog.contains(document.activeElement)) list.current?.focus({ preventScroll: true });
    });
    observer.observe(dialog, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });

    return () => {
      // 授权变化也会卸载。先收起模态再恢复原按钮，避免聚焦仍处于 inert 状态的背景。
      observer.disconnect();
      dialog.close?.();
      page.style.overflowY = overflow;
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true });
      page.scrollTop = position;
    };
  }, []);

  useLayoutEffect(() => {
    const viewport = list.current;
    if (!viewport || !scrollTo) return;
    const target = viewport.querySelector<HTMLElement>('#' + scrollTo);
    if (!target) return;
    // 只移动抽屉内部，不能让 scrollIntoView 把背后的商品页一起卷走。
    const bottom = target.getBoundingClientRect().bottom - viewport.getBoundingClientRect().bottom;
    if (bottom > 0) viewport.scrollTop += bottom;
  }, [scrollTo]);

  return (
    <dialog
      ref={element}
      className="bottom-drawer-host"
      aria-label={title}
      aria-modal="true"
      onKeyDown={handleKey}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="bottom-drawer">
        <div className="bottom-drawer__header">
          <h2 className="shop-title">{title}</h2>
          <ShopButton variant="plain" onClick={onClose}>{feedback.close}</ShopButton>
        </div>
        <div ref={list} className="bottom-drawer__scroll" role="region" aria-label={title} tabIndex={0}>
          <div className="bottom-drawer__body">{children}</div>
        </div>
      </div>
    </dialog>
  );
}
