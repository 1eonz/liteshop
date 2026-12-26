/**
 * 微信查询的最小取消能力。仅由微信构建插件提供给使用 AbortController 的模块。
 * 只支持查询层实际使用的单次 abort 事件，不依赖 DOM、Event 或浏览器全局。
 */

/** 本程序的取消回调不读取 DOM 事件，仅调用 Taro 请求任务的 abort。 */
type CancelListener = () => void;

/** 取消后保持终态，保留第一次原因。重复添加同一监听只通知一次。 */
class QuerySignal {
  aborted = false;
  reason?: unknown;
  private listeners = new Set<CancelListener>();

  /** 已结束请求不会补发生命周期事件，也不再持有新的监听。 */
  addEventListener(type: string, listener: CancelListener) {
    if (type === 'abort' && !this.aborted) this.listeners.add(listener);
  }

  /** 任务已经完成时由传输层解除监听。 */
  removeEventListener(type: string, listener: CancelListener) {
    if (type === 'abort') this.listeners.delete(listener);
  }

  /** 每个监听最多派发一次。先进入终态，避免取消回调递归触发。 */
  cancel(reason?: unknown) {
    if (this.aborted) return;
    this.aborted = true;
    this.reason = reason ?? Object.assign(new Error('请求已取消'), { name: 'AbortError' });
    try {
      this.listeners.forEach((listener) => listener());
    } finally {
      this.listeners.clear();
    }
  }
}

/** 供 React Query 按标准构造器形式申请一份独立信号。 */
export class QueryCancellation {
  readonly signal = new QuerySignal();

  /** 对同一请求多次取消只通知一次。 */
  abort(reason?: unknown) {
    this.signal.cancel(reason);
  }
}

/** 优先使用宿主原有实现。使用属性读取，避免 ProvidePlugin 为本模块再次注入自身。 */
export const supportedAbortController = typeof globalThis !== 'undefined' && typeof globalThis.AbortController === 'function'
  ? globalThis.AbortController : QueryCancellation;
