/** 店铺资料、买家登录和短时声明。调用方处理界面反馈，服务不保存令牌。 */
import type { SessionCreate } from '@liteshop/shared-types';
import { createClient, intentHeader, write } from '../../api/client';
import { channelShop } from '../../platform/catalogAccess';
import { StoreError } from '../../api/protocol';
import { useBuyer } from '../../store/session';
import { feedback } from '../../words/feedback';

export const storeService = {
  /** 按当前店读取经营版本与本次可用能力。 */
  load(signal?: AbortSignal) {
    // 进入查询缓存及会话比对前统一裁剪，使同一门店的展示和复核始终使用本渠道的有效范围。
    return createClient(signal)('getShop', {}).then((shop) => {
      if (shop.code !== useBuyer.getState().shop) throw new StoreError(feedback.scopeChanged);
      return channelShop(shop, __PUBLIC_BROWSE_ONLY__);
    });
  },
  /** 微信临时码和本机演示身份均经服务端交换，不直接作为后续请求的买家凭证。 */
  login(body: SessionCreate, requestId: string) {
    return write('login', { header: intentHeader(requestId), body });
  },
  /** 只注销当前买家会话，不清除服务端保存的订单和地址。 */
  logout(requestId: string) {
    return write('logout', { header: intentHeader(requestId) });
  },
  /** 由买家明确同意后调用，拒绝和取消不向后台提交。 */
  confirm(requestId: string) {
    return write('confirmAge', { header: intentHeader(requestId), body: { confirmed: true } });
  },
};
