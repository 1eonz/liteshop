/** 服务处理仅做展示资格的保守判断，真实退款仍由服务端在原单锁内核实渠道。 */
import type { AdminOrderResponse, TicketResponse } from '@liteshop/shared-types'

/** 工单必须来自原单最新详情，不能使用待办行的历史状态决定按钮。 */
export function ticketPolicy(
  ticket: Pick<TicketResponse, 'kind' | 'status' | 'orderId' | 'returnRequested' | 'inspection'> & Partial<Pick<TicketResponse, 'id'>>,
  order: Pick<AdminOrderResponse, 'id' | 'status' | 'paymentStatus' | 'shipments'> & Partial<Pick<AdminOrderResponse, 'itemCount'>>,
) {
  const isRefund = ticket.kind === 'REFUND'
  const pending = isRefund && order.paymentStatus === 'REFUNDING'
  const editable = ticket.orderId === order.id && ticket.status === 'OPEN' && !pending
  const beforeShipping = !ticket.returnRequested && !ticket.inspection
    && order.status === 'PAID' && !order.shipments.length
  const afterShipping = ticket.returnRequested && !!ticket.inspection && ticket.inspection.ticketId === ticket.id
    && ticket.inspection.received === order.itemCount
    && ticket.inspection.received === ticket.inspection.restocked + ticket.inspection.quarantined
    && (order.status === 'SHIPPED' || order.status === 'COMPLETED') && order.shipments.length > 0
  const eligible = order.paymentStatus === 'SUCCESS' && (beforeShipping || !!afterShipping)

  return {
    pending,
    editable,
    canReject: editable && !ticket.inspection,
    canReply: editable && !isRefund,
    canRefund: editable && isRefund && eligible,
  }
}
