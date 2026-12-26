/** 构建与门店同时启用本地演示时才创建随机设备码。真实渠道不读写此键。 */
import Taro from '@tarojs/taro';
import type { PaymentMode, SessionCreate } from '@liteshop/shared-types';
import { StoreError } from '../api/protocol';
import { feedback } from '../words/feedback';
import { supportsWeChat, wechatCode } from './capabilities';
import { newId } from './identifier';

/** 登录按钮用同一条件决定是否可用，避免展示无法完成的入口。 */
export function canLogin(mode: PaymentMode) {
  return __LOCAL_SIMULATION__ ? mode === 'LOCAL' : mode === 'WECHAT' && supportsWeChat;
}

/** 本机只保留独立门店的随机演示标识以找回订单。会话、声明、收货资料均不持久化。 */
export async function loginInput(shop: string, mode: PaymentMode): Promise<SessionCreate> {
  if (!canLogin(mode)) throw new StoreError(feedback.unavailable);
  if (!__LOCAL_SIMULATION__) return { mode: 'WECHAT', code: await wechatCode() };
  const key = 'qihe.demo.device.' + shop;
  const saved = Taro.getStorageSync<string>(key);
  if (typeof saved === 'string' && saved) return { mode: 'LOCAL', code: saved };
  const code = await newId();
  Taro.setStorageSync(key, code);
  return { mode: 'LOCAL', code };
}
