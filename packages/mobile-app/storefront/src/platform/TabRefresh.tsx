/** 微信原生下拉只由当前 tab 挂载。隐藏时立即收起指示器，未完成的请求仍由 React Query 隔离。 */
import { useEffect, useState } from 'react';
import Taro, { useDidHide, usePullDownRefresh } from '@tarojs/taro';
import { platformResult } from './bridge';
import { createRefreshCycle } from './refreshCycle';

/** 页面提供两个有序的只读步骤，门店检查失败或身份变化时返回 false。 */
export interface TabRefreshProps {
  readShop: () => Promise<boolean>;
  readPage: () => Promise<void>;
}

/** 适配微信回调与 Taro Promise。页面已经销毁时平台可能拒绝收起，此时无需重试或覆盖业务错误。 */
function stopIndicator() {
  void platformResult((callbacks) => Taro.stopPullDownRefresh(callbacks)).catch(() => undefined);
}

/** 同页连续下拉合并为一次。生命周期解绑交给 Taro，业务查询完成与页面销毁都释放刷新状态。 */
export default function TabRefresh({ readShop, readPage }: TabRefreshProps) {
  const [cycle] = useState(() => createRefreshCycle(stopIndicator));
  usePullDownRefresh(() => {
    // Query 负责错误展示，避免宿主为同一失败再发一个未处理的拒绝事件。
    void cycle.run(readShop, readPage).catch(() => undefined);
  });
  useDidHide(cycle.stop);
  useEffect(() => cycle.stop, [cycle]);
  return null;
}
