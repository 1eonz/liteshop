/** 买家订单的展示和可操作性只来自服务端能力及当前页可见范围，不引入额外状态机。 */
import type { OrderResponse, OrderSummary } from '@liteshop/shared-types';

/** 只从履约状态确定当前节点。退款不回退已发货的事实，取消单没有可延续的节点。 */
export function fulfillmentStep(status: OrderSummary['status']) {
  switch (status) {
    case 'PENDING_PAYMENT': return 0;
    case 'PAID': return 1;
    case 'SHIPPED': return 2;
    case 'COMPLETED': return 3;
    case 'CANCELLED': return null;
  }
}

/** 仅以已展示的件数判断是否需要恢复声明，金额始终沿用服务端总额。 */
export function hasHiddenGroup(order: Pick<OrderResponse, 'itemCount' | 'groups'>) {
  const visible = order.groups.reduce((count, group) =>
    count + group.items.reduce((sum, item) => sum + item.quantity, 0), 0);
  return visible < order.itemCount;
}

/** 已付且尚未发货的订单可以提交一笔整单退款申请，开放中的同类申请不能重复提交。 */
export function permitsRefund(order: Pick<OrderResponse, 'status' | 'paymentStatus' | 'tickets' | 'canRequestService'>) {
  return order.canRequestService && order.status === 'PAID' && order.paymentStatus === 'SUCCESS'
    && !order.tickets.some((item) => item.kind === 'REFUND' && item.status === 'OPEN');
}

/** 已交运整单退回与未发货退款分开。已实收即使尚未退款，也不能再建立第二张退回申请。 */
export function permitsReturn(order: Pick<OrderResponse, 'status' | 'paymentStatus' | 'tickets' | 'canRequestService'>) {
  const shipped = order.status === 'SHIPPED' || order.status === 'COMPLETED';
  return order.canRequestService && shipped && order.paymentStatus === 'SUCCESS'
    && !order.tickets.some((item) => item.kind === 'REFUND' && (item.status === 'OPEN' || item.inspection));
}

/** 以服务器绝对时间计算剩余支付秒数。倒计时到零不能在客户端直接取消订单。 */
export function secondsLeft(order: Pick<OrderSummary, 'expiresAt'>, now: number) {
  const end = Date.parse(order.expiresAt);
  return Number.isFinite(end) ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;
}
