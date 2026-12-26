/** 对齐微信只回调的旧基础库与 Taro 同时返回 Promise 的实现，仅用于一次性能力。 */
interface PlatformCallbacks<T> {
  success: (result: T) => void;
  fail: (error: unknown) => void;
}

/** 只采用最先完成的结果。即使回调已处理，也订阅返回的 Promise，避免其拒绝成为未处理异常。 */
export function platformResult<T>(start: (callbacks: PlatformCallbacks<T>) => Promise<T> | void): Promise<T> {
  return new Promise((resolve, reject) => {
    const result = start({ success: resolve, fail: reject });
    if (result && typeof result.then === 'function') void result.then(resolve, reject);
  });
}
