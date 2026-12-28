/** 概览只收集待办引用。汇总一律由 getSummary 提供，不把当前页计为全店数据。 */
import type { OrderSummary } from '@liteshop/shared-types'
// 概览每个工作区只预览最近四项，服务端分页上限为 100。
export const PREVIEW_SIZE = 4

/** 仅预览当前页已核实收款的订单。空预览且有后续页时提示继续核对，不能断言全店无待办。 */
export function waitingOrders(list: OrderSummary[], total: number) {
  const rows = list.filter(row => row.status === 'PAID' && row.paymentStatus === 'SUCCESS').slice(0, PREVIEW_SIZE)
  return { rows, more: total > list.length }
}
