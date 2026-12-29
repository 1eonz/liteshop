/** 买家订单的展示和可操作性只来自服务端能力及当前页可见范围，不引入额外状态机。 */
import type { OrderLine, OrderResponse, OrderSummary, TicketCreate, TicketKind, TicketResponse } from '@liteshop/shared-types';
import { orderWords } from '../../words/orders.ts';

/** 仅在订单查询成功且当前页为空时调用。先恢复有效页码，再由买家决定是否清除筛选。 */
export function orderListRecovery(page: number, status?: OrderSummary['status']) {
  if (page > 1) return { action: 'first', description: orderWords.emptyPage } as const;
  if (status) return { action: 'all', description: orderWords.emptyStatus } as const;
  return { action: 'home', description: orderWords.emptyShop } as const;
}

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

/** 已支付且未隐藏明细才允许向服务端核验凭证。取消后迟到的款项不属于一次成交。 */
export function canReadVoucher(order: Pick<OrderResponse, 'status' | 'paymentStatus' | 'itemCount' | 'groups'>) {
  const paid = ['SUCCESS', 'REFUNDING', 'REFUNDED'].includes(order.paymentStatus);
  return paid && order.status !== 'CANCELLED' && order.status !== 'PENDING_PAYMENT' && !hasHiddenGroup(order);
}

/** 只按原单状态与逐笔工单核对是否能继续退款，仍允许独立的咨询和质量反馈。 */
type RefundEligibility = Pick<OrderResponse, 'status' | 'paymentStatus' | 'tickets' | 'canRequestService' | 'refundedCents'>;

/** 实收后还未核实的工单仍占用本单退款入口；已经核实的上一笔不阻止再次按件退回。 */
function canStartRefund(order: RefundEligibility) {
  return order.canRequestService && order.paymentStatus === 'SUCCESS'
    && !order.tickets.some((item) => item.kind === 'REFUND'
      && (item.status === 'OPEN' || (item.inspection && !item.refundVerified)));
}

/** 已经部分退回的订单再走整退会重复申请旧金额，即使当前支付状态仍为 SUCCESS 也不开放。 */
function untouchedRefund(order: RefundEligibility) {
  return !order.refundedCents && !order.tickets.some((item) => item.kind === 'REFUND' && item.refundVerified);
}

/** 已付且尚未发货的订单可以提交一笔整单退款申请。 */
export function permitsRefund(order: RefundEligibility) {
  return order.status === 'PAID' && canStartRefund(order) && untouchedRefund(order);
}

/** 仅在已交运、尚未退过且没有在途申请时允许整单退回。 */
export function permitsReturn(order: RefundEligibility) {
  return (order.status === 'SHIPPED' || order.status === 'COMPLETED') && canStartRefund(order) && untouchedRefund(order);
}

/** 首次退回时服务端可能省略剩余件数。零为明确退清，不得回退到原购买数。 */
export function unitsRemaining(line: OrderLine) {
  return line.returnableQuantity ?? line.quantity;
}

/** 仅页面区分两种退回入口。按件与整退最终都使用契约的 REFUND 工单。 */
export type SupportChoice = TicketKind | 'RETURN_UNITS';

/** 退清的规格不可再申请按件退回，但仍能反馈质量问题。 */
export function supportChoices(order: OrderResponse): SupportChoice[] {
  const items = order.groups.flatMap((group) => group.items);
  if (!order.canRequestService || !items.length) return [];
  const choices: SupportChoice[] = ['SERVICE', 'QUALITY'];
  if (permitsRefund(order) || (permitsReturn(order) && items.every((line) => unitsRemaining(line) === line.quantity))) {
    choices.push('REFUND');
  }
  const shipped = order.status === 'SHIPPED' || order.status === 'COMPLETED';
  if (shipped && canStartRefund(order) && items.some((line) => unitsRemaining(line) > 0)) {
    choices.push('RETURN_UNITS');
  }
  return choices;
}

/** 提交时重新核对当前可见行、实收余量和本次确认。仅按件申请携带件数，退款金额始终由服务端计算。 */
export function supportRequest(
  order: OrderResponse, choice: SupportChoice, skuId: string, text: string, confirmed: boolean, quantity: number,
): TicketCreate | undefined {
  const description = text.trim();
  const line = order.groups.flatMap((group) => group.items).find((item) => item.skuId === skuId);
  if (!line || !description || !supportChoices(order).includes(choice)) return;
  if (choice === 'RETURN_UNITS') {
    if (!confirmed || !Number.isInteger(quantity) || quantity < 1 || quantity > unitsRemaining(line)) return;
    return { kind: 'REFUND', skuId, description, returnRequested: true, returnQuantity: quantity };
  }
  if (choice === 'REFUND' && permitsReturn(order)) {
    if (!confirmed) return;
    return { kind: 'REFUND', skuId, description, returnRequested: true };
  }
  return { kind: choice, skuId, description };
}

/** 逐笔核实只采用该工单标志。旧工单没有渠道确认字段时不能用后续整单全退状态补写到账。 */
export function ticketFunds(ticket: TicketResponse) {
  if (ticket.refundVerified) return 'verified';
  if (ticket.status === 'REJECTED') return 'rejected';
  return 'unverified';
}

/** 以服务器绝对时间计算剩余支付秒数。倒计时到零不能在客户端直接取消订单。 */
export function secondsLeft(order: Pick<OrderSummary, 'expiresAt'>, now: number) {
  const end = Date.parse(order.expiresAt);
  return Number.isFinite(end) ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;
}
