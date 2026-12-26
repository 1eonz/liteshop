/** 同一页面的下拉、计时和恢复共用一次门店复核，标记只在本次可见期间生效。 */
export function createRefreshCycle() {
  let current: { finish?: () => void } | undefined;

  /** 隐藏、卸载和查询结束共享一次收尾。只有微信下拉需要通知宿主收起刷新指示器。 */
  function stop() {
    const visit = current;
    current = undefined;
    visit?.finish?.();
  }

  /** 先读门店，仍在前台才继续。下拉若遇到已经运行的定时检查，等这一轮结束即可。 */
  async function refresh(readShop: () => Promise<boolean>, readPage: () => Promise<void>, finish?: () => void) {
    if (current) {
      current.finish ??= finish;
      return;
    }
    const visit = { finish };
    current = visit;
    try {
      const ready = await readShop();
      if (ready && current === visit) await readPage();
    } finally {
      if (current === visit) stop();
    }
  }
  return { run: refresh, stop };
}
