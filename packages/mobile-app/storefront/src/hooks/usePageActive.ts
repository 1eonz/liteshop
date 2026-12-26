/** 可见性属于单个 Taro 页面，不能以全局布尔值替代，否则切换时会同时唤醒所有保留的页面。 */
import { createContext, useContext } from 'react';

// 默认关闭查询，只有完成店铺检查并进入前台的页面才能订阅本人资料。
export const PageActivity = createContext(false);

/** 仅暂停后台查询和定时器，保留页面上的草稿、规格以及等待原生组件返回的现场。 */
export function usePageActive() {
  return useContext(PageActivity);
}
