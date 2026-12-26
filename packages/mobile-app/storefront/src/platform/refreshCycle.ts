/** 每个原生 tab 独占一次下拉刷新。标识只用于隔离可见周期，不保存授权资料或重放业务动作。 */
export function createRefreshCycle(stopIndicator: () => void) {
  let current: object | undefined;

  /** 隐藏、卸载和查询结束共享同一收尾，防止迟到的响应关闭下一次下拉。 */
  function stop() {
    if (!current) return;
    current = undefined;
    stopIndicator();
  }

  /** 始终先读门店。失败由对应查询展示，当前页仍可见且身份有效时才继续刷新内容。 */
  async function refresh(readShop: () => Promise<boolean>, readPage: () => Promise<void>) {
    if (current) return;
    const visit = {};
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
