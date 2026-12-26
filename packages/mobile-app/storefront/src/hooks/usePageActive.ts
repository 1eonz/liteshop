/** 可见性属于单个 Taro 页面，不能以全局布尔值替代，否则切换时会同时唤醒所有保留的页面。 */
import { createContext, useContext } from 'react';

// 恢复时先让本页查询拿到当前授权的数据。查询完成前不能显示旧内容或打开原生顶层抽屉。
export const PageActivity = createContext<'hidden' | 'reading' | 'active'>('hidden');

/** 门店已经复核的页面可以读取资料。后台、断网及仍在核对门店的页面不参与查询。 */
export function usePageReadable() {
  return useContext(PageActivity) !== 'hidden';
}

/** 仅暂停后台查询和定时器，保留页面上的草稿、规格以及等待原生组件返回的现场。 */
export function usePageActive() {
  return useContext(PageActivity) === 'active';
}
