/** 支付创建、主动核对与本地结果模拟独立提交。每种操作在服务端有各自的幂等作用域。 */
import type { LocalPaymentUpdate } from '@liteshop/shared-types';
import { intentHeader, write } from '../../api/client';
import { StoreError } from '../../api/protocol';
import { feedback } from '../../words/feedback';

export const paymentService = {
  /** 只在服务端仍允许支付时主动调起，不在重连或返回时自动创建。 */
  start(orderId: string, id: string) {
    return write('startPayment', { path: { orderId }, header: intentHeader(id) });
  },
  /** 以原订单标识核对渠道和退款结果。 */
  check(orderId: string, id: string) {
    return write('checkPayment', { path: { orderId }, header: intentHeader(id) });
  },
  /** 只有本地构建且渠道已确认为本机时才允许调用，禁止以模拟补偿真实支付失败。 */
  simulate(paymentId: string, body: LocalPaymentUpdate, id: string) {
    if (!__LOCAL_SIMULATION__) throw new StoreError(feedback.unavailable);
    return write('simulatePayment', { path: { paymentId }, header: intentHeader(id), body });
  },
};
