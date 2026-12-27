/** 概览只收集待办引用。汇总一律由 getSummary 提供，不把当前页计为全店数据。 */
import type { OrderSummary } from '@liteshop/shared-types'
import { orderService } from '../../services/orders'
// 概览每个工作区只预览最近四项，服务端分页上限为 100。
export const PREVIEW_SIZE = 4

/** 订单接口只能按订单状态筛选。跳过退款中的已付款单，并继续读后续页补足待办。 */
export async function waitingOrders(signal: AbortSignal) {
  const waiting: OrderSummary[] = []
  let page = 1
  let totalPages = 1
  do {
    signal.throwIfAborted()
    const result = await orderService.list({ status: 'PAID', page, size: 20 })
    if (page === 1) totalPages = Math.ceil(result.total / result.size)
    for (const order of result.list) {
      if (order.paymentStatus === 'SUCCESS' && !waiting.some(item => item.id === order.id)) waiting.push(order)
      if (waiting.length === PREVIEW_SIZE) return waiting
    }
    page += 1
  } while (page <= totalPages)
  return waiting
}
