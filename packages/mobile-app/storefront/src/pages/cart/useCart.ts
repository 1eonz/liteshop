/** 购物车本页的读取、写入和结算互斥。只缓存本店本次登录下已确认的清单，失败后不推算实物数量。 */
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { LineInput } from '@liteshop/shared-types';
import { queryClient } from '../../api/query';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { usePageActive, usePageReadable } from '../../hooks/usePageActive';
import { useCheckoutNavigation } from '../../features/cart/useCheckoutNavigation';
import { cartService } from '../../services/cart';
import { useBuyer } from '../../store/session';
import { cartWords } from '../../words/cart';
import { cartAvailability } from '../../features/cart/model';

/** 不传目标件数表示整行移除，不能把减到一件解释成要删除。 */
interface CartChange {
  skuId: string;
  quantity?: number;
}

/** 首屏与回前台先读，复核完成再允许编辑。同步锁堵住下一次渲染前的跨按钮连点。 */
export function useCart() {
  const scope = useBuyer((state) => state.scope);
  const readable = usePageReadable();
  const active = usePageActive();
  const lock = useRef(false);
  const navigation = useCheckoutNavigation();
  const { navigating } = navigation;
  const [excluded, setExcluded] = useState<string[]>([]);
  const key = ['buyer', scope, 'cart'];
  const cart = useQuery({ queryKey: key, queryFn: ({ signal }) => cartService.read(signal), enabled: readable });
  const change = useDebounceAction(({ skuId, quantity }: CartChange, id) => {
    if (quantity === undefined) return cartService.remove(skuId, id);
    return cartService.set(skuId, { mode: 'SET', quantity }, id);
  }, 500);
  const { disabled, canReload } = cartAvailability({
    active, reading: cart.isFetching, writing: change.busy, navigating,
    confirmed: cart.isSuccess && !change.error,
  });

  /** 同一份购物车只允许一个进行中的意图。授权变化后已排队的旧回调不能接管新身份。 */
  function enter(allowed: boolean) {
    if (!allowed || lock.current || navigation.blocked() || scope !== useBuyer.getState().scope) return false;
    lock.current = true;
    return true;
  }

  /** 只有变更类控件等待 500 毫秒冷却。买家仍能操作不产生写入的勾选和重新读取。 */
  const changesDisabled = disabled || change.cooling;

  /** 成功后取消更早的读取，避免旧响应覆盖本次服务端确认的清单。 */
  function apply(input: CartChange) {
    if (!enter(!changesDisabled)) return;
    void change.run(input).then((result) => {
      if (!result || scope !== useBuyer.getState().scope) return;
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, result);
      if (input.quantity === undefined) setExcluded((previous) => previous.filter((id) => id !== input.skuId));
    }).finally(() => { lock.current = false; });
  }

  /** 写入回执可能丢失。重新加载只读本店清单，成功后解除结算锁，绝不自动再写一次。 */
  function reload() {
    if (!enter(canReload)) return;
    void cart.refetch({ cancelRefetch: false }).then((result) => {
      if (!result.isSuccess || scope !== useBuyer.getState().scope) return;
      // 已明确读回结果。再次操作即使目标件数相同，也不能拿上次的回执代替新请求。
      change.acknowledgeRead();
      const present = new Set(result.data.items.map((line) => line.skuId));
      setExcluded((previous) => previous.filter((id) => present.has(id)));
    }).finally(() => { lock.current = false; });
  }

  /** 写请求和导航各自同步上锁，任何一侧先开始，都不能在下一帧之前触发另一侧。 */
  function checkout(items: LineInput[]) {
    if (!items.length || disabled || lock.current || scope !== useBuyer.getState().scope) return;
    navigation.checkout({ items, fromCart: true });
  }

  const message = change.error ? change.error + ' ' + cartWords.review : '';
  return {
    cart, excluded, setExcluded, apply, checkout, reload, disabled, changesDisabled,
    message, saving: change.busy, navigating,
  };
}
