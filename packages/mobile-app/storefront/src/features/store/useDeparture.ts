/** 正常页和门店加载失败页共用同一个退出流程。先发起注销，立即清空本地，再独立接收确认。 */
import { useRef } from 'react';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { useBuyer, endVisit, signOut } from '../../store/session';
import { storeService } from '../../services/store';
import { switchSection } from '../../navigation';

/** 登录买家使用原会话提交注销，访客离店仅撤销本地声明和选择。调用方只传本机允许的目标门店。 */
export function useDeparture() {
  const leaving = useRef(false);
  const logout = useDebounceAction(async (shop: string, id) => {
    // 请求在清理本地前启动，以便捕获旧买家的鉴权头。不能等待网络返回后才清理页面。
    endVisit(shop, storeService.logout(id));
  });

  /** 即使设备无法生成请求标识，退出仍须生效。同步锁避免第二次点击抢先跳过远端注销。 */
  async function leaveShop(shop: string) {
    if (leaving.current || !__APPROVED_SHOPS__.some((entry) => entry.code === shop)) return;
    leaving.current = true;
    const current = useBuyer.getState();
    try {
      if (current.session) {
        await logout.run(shop);
        if (current.scope === useBuyer.getState().scope) signOut(shop, true);
      } else {
        endVisit(shop);
      }
      if (current.shop !== shop && useBuyer.getState().shop === shop) void switchSection('home');
    } finally {
      leaving.current = false;
    }
  }

  return { busy: logout.busy, leaveShop };
}
