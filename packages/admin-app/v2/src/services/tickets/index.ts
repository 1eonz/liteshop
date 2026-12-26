/** 工单状态与资金结果分开处理，退款状态只能查询原订单确认。 */
import type { ApiRequest, TicketUpdate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const ticketService = {
  /** 工单列表使用全店状态筛选，正文仅在业务组件内展示。 */
  list: (query: ApiRequest<'listTickets'>['query']) => request('listTickets', { query }),

  /** 同一答复结果不明时沿用请求号，可核对已登记的整单退款。 */
  reply({ ticketId, body }: { ticketId: string, body: TicketUpdate }, id: string) {
    return request('replyTicket', { path: { ticketId }, body, header: writeHeader(id) })
  },
}
