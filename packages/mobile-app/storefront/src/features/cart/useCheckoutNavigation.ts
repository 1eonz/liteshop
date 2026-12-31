/** 直接购买与购物车复用结算导航，成功后由原页生命周期释放锁，失败由本次调用释放。 */
import { useState } from 'react';
import { useDidHide, useDidShow } from '@tarojs/taro';
import { openCheckout } from '../../navigation';
import type { Selection } from '../../store/session';
import { createCheckoutGate } from './checkoutGate';

/** H5 的受理回调早于转场。不能在 finally 解锁，否则第二击仍可能在原页面继续压栈。 */
export function useCheckoutNavigation() {
  const [gate] = useState(createCheckoutGate);
  const [navigating, setNavigating] = useState(false);
  useDidHide(gate.hide);
  useDidShow(() => {
    if (gate.show()) setNavigating(false);
  });

  /** 调用页负责校验购买资格，选择只在真正取得导航锁后写入内存。 */
  function checkout(selection: Selection) {
    const token = gate.begin();
    if (!token) return;
    setNavigating(true);
    void openCheckout(selection).then((accepted) => {
      if (!accepted && gate.fail(token)) setNavigating(false);
    });
  }

  return { checkout, navigating, blocked: gate.blocked };
}
