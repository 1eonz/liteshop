/** 每个购物车或商品页独享一个结算入口。平台受理请求和页面离开是两个不同的时刻。 */
export function createCheckoutGate() {
  let current: symbol | undefined;
  let hidden = false;
  return {
    /** 同步占用入口，防止一次手势导致两次压栈。隐藏期间的迟到事件也不响应。 */
    begin() {
      if (current || hidden) return;
      current = Symbol();
      return current;
    },
    /** 只允许本轮失败释放本轮锁，防止先前的异步失败解锁新一轮。 */
    fail(token: symbol) {
      if (current !== token) return false;
      current = undefined;
      return true;
    },
    /** 即使导航 Promise 已完成，也要保持互斥直到原页面恢复。 */
    hide() {
      hidden = true;
    },
    /** 首次显示或重复显示都不算返回，只有经过隐藏才允许再次结算。 */
    show() {
      if (!hidden) return false;
      hidden = false;
      current = undefined;
      return true;
    },
    /** 状态更新尚未渲染时，其他按钮也能同步判断本次结算是否已开始。 */
    blocked() {
      return hidden || Boolean(current);
    },
  };
}
