/** 导航能力集中处理失败。跨页只传公开主题标识，避免把搜索词等个人输入带到地址栏。 */
import Taro from '@tarojs/taro';
import type { GuideKey } from './features/guides/model';
import { messages } from './i18n';
import { guidePath, serviceRoot, tabPath, sceneUrl, type subpages, type tabs } from './routes';
import { useBuyer, type Selection } from './store/session';
import type { Department } from '@liteshop/shared-types';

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

/** 订单创建后替换确认页，避免系统返回重复提交已消费的报价。 */
export function openScene(scene: keyof typeof subpages, id?: string, replace = false) {
  const url = sceneUrl(scene, id);
  const result = replace ? Taro.redirectTo({ url }) : Taro.navigateTo({ url });
  return result.catch(notifyNavigationFailure);
}

/** 原生 tab 路由不能携带查询参数，分类意图暂存于会话，换店或退出专区时清空。 */
export function openCatalog(department?: Department) {
  useBuyer.setState({ department });
  return switchSection('catalog');
}

/** 返回平台是否受理跳转。明确失败时只清理此次选择，避免误清新会话的购买意图。 */
export async function openCheckout(selection: Selection): Promise<boolean> {
  useBuyer.setState({ selection });
  try {
    await Taro.navigateTo({ url: sceneUrl('checkout') });
    return true;
  } catch {
    if (useBuyer.getState().selection === selection) useBuyer.setState({ selection: undefined });
    notifyNavigationFailure();
    return false;
  }
}

/** 二级页具有原生返回栈时返回原页，扫码和 H5 深链无上页时回首页。 */
export function returnToStore() {
  if (Taro.getCurrentPages().length < 2) return switchSection('home');
  return Taro.navigateBack().catch(() => switchSection('home'));
}
