/** 导航能力集中处理失败。跨页只传公开主题标识，避免把搜索词等个人输入带到地址栏。 */
import Taro from '@tarojs/taro';
import type { GuideKey } from './guides';
import { messages } from './i18n';
import { guidePath, serviceRoot, tabPath, type tabs } from './routes';

/** 由平台展示短提示，不回显内部错误或原始路由。 */
function notifyNavigationFailure() {
  void Taro.showToast({ title: messages.navError, icon: 'none' });
}

/** tab 页必须通过 switchTab 切换，保留各自的页面缓存与滚动上下文。 */
export function switchSection(tab: typeof tabs[number]) {
  return Taro.switchTab({ url: '/' + tabPath(tab) }).catch(notifyNavigationFailure);
}

/** 进入服务分包并保留返回栈，未指定主题时展示所有公开指引。 */
export function openGuide(key?: GuideKey) {
  const url = '/' + serviceRoot + '/' + guidePath + (key ? '?topic=' + key : '');
  return Taro.navigateTo({ url }).catch(notifyNavigationFailure);
}
