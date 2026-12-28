/** 服务处理仅做展示资格的保守判断，真实退款仍由服务端在原单锁内核实渠道。 */
import type { AdminOrderResponse, TicketResponse } from '@liteshop/shared-types'

/** 工单必须来自原单最新详情，不能使用待办行的历史状态决定按钮。 */
export function ticketPolicy(
  ticket: Pick<TicketResponse, 'kind' | 'status' | 'orderId' | 'returnRequested' | 'inspection'
    | 'refundVerified' | 'returnQuantity' | 'refundCents'> & Partial<Pick<TicketResponse, 'id'>>,
  order: Pick<AdminOrderResponse, 'id' | 'status' | 'paymentStatus' | 'shipments' | 'refundedCents'>
    & Partial<Pick<AdminOrderResponse, 'itemCount' | 'totalCents'>>,
) {
  const isRefund = ticket.kind === 'REFUND'
  // 历史驳回工单不应被同笔交易后续的另一张退款申请标注为处理中。
  const pending = isRefund && ticket.status !== 'REJECTED' && !ticket.refundVerified && order.paymentStatus === 'REFUNDING'
  const editable = ticket.orderId === order.id && ticket.status === 'OPEN' && !pending && !ticket.refundVerified
  const count = ticket.returnQuantity ?? 0
  const beforeShipping = !count && !ticket.returnRequested && !ticket.inspection
    && order.status === 'PAID' && !order.shipments.length
  const afterShipping = ticket.returnRequested && !!ticket.inspection && ticket.inspection.ticketId === ticket.id
    && ticket.inspection.received === (count || order.itemCount)
    && ticket.inspection.received === ticket.inspection.restocked + ticket.inspection.quarantined
    && (order.status === 'SHIPPED' || order.status === 'COMPLETED') && order.shipments.length > 0
  // 历史整退没有申请金额时可沿用原单总额。按件退款必须拿到服务端按实付核定的分值。
  const refunded = order.refundedCents ?? 0
  const amount = ticket.refundCents
  const amountValid = count > 0
    ? Number.isInteger(count) && count <= (order.itemCount ?? 0) && !!amount
      && Number.isInteger(amount) && amount > 0 && amount + refunded <= (order.totalCents ?? 0)
    : count === 0 && refunded === 0 && (amount === undefined || amount === order.totalCents)
  const eligible = amountValid && order.paymentStatus === 'SUCCESS' && (beforeShipping || !!afterShipping)

  return {
    pending,
    editable,
    canReject: editable && !ticket.inspection,
    canReply: editable && !isRefund,
    canRefund: editable && isRefund && eligible,
  }
}

/** 已关闭工单以本次处理结果为准，只有原单资金明确退回时才展示退款已核实。 */
export function ticketResult(
  ticket: Pick<TicketResponse, 'status' | 'kind' | 'refundVerified' | 'returnQuantity'>,
  payment: AdminOrderResponse['paymentStatus'],
) {
  if (ticket.status === 'REJECTED') return 'rejected'
  if (ticket.status !== 'RESOLVED') return
  if (ticket.kind !== 'REFUND') return 'resolved'
  if (ticket.refundVerified || (ticket.refundVerified === undefined && !ticket.returnQuantity && payment === 'REFUNDED')) {
    return 'refundVerified'
  }
  if (payment !== 'REFUNDING') return 'refundReview'
}
