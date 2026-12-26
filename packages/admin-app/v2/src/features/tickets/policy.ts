/** 服务处理仅做展示资格的保守判断，真实退款仍由服务端在原单锁内核实渠道。 */
import type { AdminOrderResponse, TicketResponse } from '@liteshop/shared-types'

/** 工单必须来自原单最新详情，不能使用待办行的历史状态决定按钮。 */
export function ticketPolicy(
  ticket: Pick<TicketResponse, 'kind' | 'status' | 'orderId'>,
  order: Pick<AdminOrderResponse, 'id' | 'status' | 'paymentStatus' | 'shipments'>,
) {
  const isRefund = ticket.kind === 'REFUND'
  const pending = isRefund && order.paymentStatus === 'REFUNDING'
  const editable = ticket.orderId === order.id && ticket.status === 'OPEN' && !pending
  const eligible = order.status === 'PAID' && order.paymentStatus === 'SUCCESS' && !order.shipments.length

  return {
    pending,
    editable,
    canReply: editable && !isRefund,
    canRefund: editable && isRefund && eligible,
  }
}
