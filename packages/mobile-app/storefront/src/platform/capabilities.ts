/** 微信小程序的原生能力。调用前由业务确认当前店铺与构建模式，用户拒绝时不重复申请。 */
import Taro from '@tarojs/taro';
import type { Address, WechatPaymentArgs } from '@liteshop/shared-types';
import { StoreError } from '../api/protocol';
import { feedback } from '../words/feedback';
import { isConfirmedReturn } from './receipt';
import { platformResult } from './bridge';

export const supportsWeChat = true;

/** 只交换临时登录码，不申请手机号、头像或用户资料。 */
export function wechatCode(): Promise<string> {
  return platformResult<Taro.login.SuccessCallbackResult>((callbacks) => Taro.login(callbacks)).then(({ code }) => {
    if (!code) throw new StoreError(feedback.unavailable);
    return code;
  });
}

/** 授权选择地址需买家明确点击，手机号仅用于收货，不存在地址簿时保留手填入口。 */
export function chooseDeliveryAddress(): Promise<Address> {
  return platformResult<Taro.chooseAddress.SuccessCallbackResult>((callbacks) => Taro.chooseAddress(callbacks)).then((data) => ({
    name: data.userName, phone: data.telNumber, province: data.provinceName, city: data.cityName,
    district: data.countyName, detail: data.detailInfo,
  }));
}

/** 微信回调仅表示收银台交互结束。即使用户取消，调用方也要查询原单。 */
export function payByWeChat(args: WechatPaymentArgs) {
  return platformResult((callbacks) => Taro.requestPayment({ ...args, ...callbacks }));
}

/** 只声明微信订单收货场景。Taro 4.3.3 的 extraData 类型仅列支付分，实参遵循微信收货组件文档。 */
interface ReceiptOptions {
  businessType: 'weappOrderConfirm';
  extraData: { merchant_id: string; merchant_trade_no: string };
  fail: () => void;
}

/** 等待组件返回本程序，校验来源与原支付单。超时只结束等待，绝不代替用户确认。 */
export function confirmByWeChat(tradeNo: string): Promise<boolean> {
  if (!tradeNo || !__MERCHANT_ID__ || !Taro.openBusinessView) {
    return Promise.reject(new StoreError(feedback.unavailable));
  }
  return new Promise((resolve) => {
    // 一次拉起只处理一次返回。用户停留过久后也要释放全局监听，迟到回调不影响另一笔订单。
    const finish = (confirmed: boolean) => {
      clearTimeout(timer);
      Taro.offAppShow(handleShow);
      resolve(confirmed);
    };
    // 只能使用本次 App.onShow 的组件回传，历史启动参数不能证明买家已操作。
    const handleShow = (event: Taro.onAppShow.CallbackResult) => {
      finish(isConfirmedReturn(event.referrerInfo, __MERCHANT_ID__, tradeNo));
    };
    const timer = setTimeout(() => finish(false), 120000);
    Taro.onAppShow(handleShow);
    try {
      const open = Taro.openBusinessView as unknown as (options: ReceiptOptions) => Promise<unknown>;
      const result = open({
        businessType: 'weappOrderConfirm',
        extraData: { merchant_id: __MERCHANT_ID__, merchant_trade_no: tradeNo },
        fail: () => finish(false),
      });
      result?.catch(() => finish(false));
    } catch {
      finish(false);
    }
  });
}
