/** H5 与微信能力严格隔离，发布环境只保留公开浏览。模拟能力由本机环境另行提供。 */
import type { Address, WechatPaymentArgs } from '@liteshop/shared-types';
import { StoreError } from '../api/protocol';
import { feedback } from '../words/feedback';

export const supportsWeChat = false;

/** 统一拒绝不支持的平台能力，不能以浏览器身份替代微信。 */
function unavailable(): Promise<never> {
  return Promise.reject(new StoreError(feedback.unavailable));
}

/** 浏览器不能获取小程序登录临时码。 */
export const wechatCode: () => Promise<string> = unavailable;
/** H5 直接手填，不向浏览器申请微信地址。 */
export const chooseDeliveryAddress: () => Promise<Address> = unavailable;
/** 禁止把小程序支付参数传给 H5 支付入口。 */
export const payByWeChat: (args: WechatPaymentArgs) => Promise<unknown> = unavailable;
/** 浏览器无法调用微信收货组件。本机模拟由独立流程处理，正式 H5 不开放原单。 */
export const confirmByWeChat: (tradeNo: string) => Promise<boolean> = unavailable;
