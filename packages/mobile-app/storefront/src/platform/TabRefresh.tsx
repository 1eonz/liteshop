/** 微信原生下拉只由当前 tab 挂载，复用页面周期内同一轮只读检查。 */
import Taro, { usePullDownRefresh } from '@tarojs/taro';
import { platformResult } from './bridge';

/** 页面在复核结束、隐藏或卸载时调用 finish，定时检查本身不会启动原生指示器。 */
export interface TabRefreshProps {
  onRefresh: (finish: () => void) => void;
}

/** 适配微信回调与 Taro Promise。页面已销毁时平台可能拒绝收起，不覆盖业务错误。 */
function stopIndicator() {
  void platformResult((callbacks) => Taro.stopPullDownRefresh(callbacks)).catch(() => undefined);
}

/** 只绑定微信事件，去重、取消和业务查询由 StoreScreen 统一处理。 */
export default function TabRefresh({ onRefresh }: TabRefreshProps) {
  usePullDownRefresh(() => onRefresh(stopIndicator));
  return null;
}
