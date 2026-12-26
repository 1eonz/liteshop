/** 一次主动付款的编排。渠道返回仅触发查证，只有服务端原单可以决定资金结果。 */
import type {
  LocalPaymentUpdate, OrderResponse, PaymentResponse, PaymentMode, WechatPaymentArgs,
} from '@liteshop/shared-types';
import { StoreError } from '../../api/protocol.ts';
import { orderWords } from '../../words/orders.ts';

/** 本机结果只能在本地演示中指定，微信渠道由平台决定结果。 */
export interface PaymentChoice {
  orderId: string;
  mode: PaymentMode;
  outcome?: LocalPaymentUpdate['outcome'];
}

/** 可注入的能力边界，离线测试可验证商户未接入、取消和异常恢复而不调用微信。 */
interface PaymentPorts {
  local: boolean;
  weapp: boolean;
  active: () => boolean;
  start: (orderId: string, id: string) => Promise<PaymentResponse>;
  check: (orderId: string, id: string) => Promise<OrderResponse>;
  simulate: (paymentId: string, body: LocalPaymentUpdate, id: string) => Promise<OrderResponse>;
  native: (args: WechatPaymentArgs) => Promise<unknown>;
}

/** 发布 H5、模拟与真实配置不一致、渠道被停用时均拒绝拉起。 */
export function supportsPayment(mode: PaymentMode, local: boolean, weapp: boolean) {
  return local ? mode === 'LOCAL' : weapp && mode === 'WECHAT';
}

/** 失败后优先查原单，不能自动再建支付单。三种服务动作有独立幂等域，可共享本次操作号。 */
export async function runPayment(choice: PaymentChoice, id: string, ports: PaymentPorts) {
  const { orderId, mode, outcome } = choice;
  // 不把外部平台原始错误和商户参数带入用户界面。
  const unavailable = () => new StoreError(orderWords.payUnavailable);
  if (!ports.active() || !supportsPayment(mode, ports.local, ports.weapp)) throw unavailable();
  if (ports.local !== Boolean(outcome)) throw unavailable();
  let attempt: PaymentResponse;
  try {
    attempt = await ports.start(orderId, id);
  } catch (error) {
    if (error instanceof StoreError && error.status >= 400 && error.status < 500 && error.status !== 409) throw error;
    if (!ports.active()) throw unavailable();
    return ports.check(orderId, id);
  }
  if (!ports.active() || attempt.orderId !== orderId || attempt.mode !== mode) throw unavailable();
  if (attempt.status !== 'PENDING') return ports.check(orderId, id);
  if (ports.local && outcome) {
    try {
      const localOrder = await ports.simulate(attempt.paymentId, { outcome }, id);
      if (!ports.active()) throw unavailable();
      // 延时结果保留真实未决态供用户查看。主动查证由页面手动触发或有限次退避触发。
      if (outcome !== 'CANCEL') return localOrder;
    } catch {
      if (!ports.active()) throw unavailable();
    }
    return ports.check(orderId, id);
  }
  if (!attempt.wechat) return ports.check(orderId, id);
  try {
    await ports.native(attempt.wechat);
  } catch {
    // 取消、平台异常和网络中断均不能直接认定未扣款，继续查询相同订单。
  }
  if (!ports.active()) throw unavailable();
  return ports.check(orderId, id);
}
