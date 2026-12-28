/** 订单、配送与订单行服务。操作返回的订单已按买家权限裁剪，禁止使用参数中的订单直接推断状态。 */
import type { ApiRequest, TicketCreate } from '@liteshop/shared-types';
import { createClient, intentHeader, write } from '../../api/client';
import { StoreError } from '../../api/protocol';
import { feedback } from '../../words/feedback';

export const orderService = {
  /** 订单列表仅返回脱敏摘要，可分页按状态筛选。 */
  list(query: ApiRequest<'listOrders'>['query'], signal?: AbortSignal) {
    return createClient(signal)('listOrders', { query });
  },
  /** 直达订单、页面恢复与手动刷新均通过该接口重新确认归属。 */
  detail(orderId: string, signal?: AbortSignal) {
    return createClient(signal)('getOrder', { path: { orderId } });
  },
  /** 原单明细完整且买家主动查看时读取成交凭证。只取服务端留存资料，不从货架补齐。 */
  voucher(orderId: string, orderNo: string, signal?: AbortSignal) {
    return createClient(signal)('getVoucher', { path: { orderId } }).then((voucher) => {
      // 业务单号不一致时整份拒收，防止在当前订单下缓存另一份明细。
      if (voucher.orderNo !== orderNo) throw new StoreError(feedback.failed);
      return voucher;
    });
  },
  /** 是否能取消以服务端核对原渠道结果为准。 */
  cancel(orderId: string, id: string) {
    return write('cancelOrder', { path: { orderId }, header: intentHeader(id) });
  },
  /** 微信组件返回成功仍需服务端复核，调用方不得自行推进状态。 */
  receipt(orderId: string, id: string) {
    return write('confirmReceipt', { path: { orderId }, header: intentHeader(id) });
  },
  /** 通过订单中的行标识提交问题或退款申请，服务进度随原订单查询。 */
  ticket(orderId: string, body: TicketCreate, id: string) {
    return write('createTicket', { path: { orderId }, header: intentHeader(id), body });
  },
};
