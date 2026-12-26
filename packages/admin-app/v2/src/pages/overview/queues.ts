/** 概览只收集待办引用。汇总一律由 getSummary 提供，不把当前页计为全店数据。 */
import type { AdminProductResponse, AdminSettingsResponse, OrderSummary } from '@liteshop/shared-types'
import { orderService } from '../../services/orders'
import { productService } from '../../services/products'
import { settingsService } from '../../services/settings'

// 概览每个工作区只预览最近四项，服务端分页上限为 100。
export const PREVIEW_SIZE = 4
const BATCH_SIZE = 100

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

/** 只收拢需要盘点的已发布规格，药师在岗与否不影响商品的展示范围。 */
function inScope(product: AdminProductResponse, settings: AdminSettingsResponse) {
  if (!product.published) return false
  if (product.department === 'PRIVATE') return settings.privateAllowed && settings.privateEnabled
  if (product.department === 'OTC') return settings.otcAllowed && settings.otcEnabled
  return true
}

/** 低库存无单独筛选接口，运营人员主动核对时逐页读取，只留下商品名、规格和数量。 */
export async function stockCandidates(signal: AbortSignal) {
  const settings = await settingsService.get()
  const candidates = new Map<string, { title: string, label: string, available: number }>()
  let page = 1
  let totalPages = 1

  do {
    signal.throwIfAborted()
    const result = await productService.list({ page, size: BATCH_SIZE })
    if (page === 1) totalPages = Math.ceil(result.total / result.size)
    for (const product of result.list) {
      if (!inScope(product, settings)) continue
      for (const sku of product.skus) {
        if (sku.availableStock <= 5) {
          candidates.set(sku.id, { title: product.title, label: sku.label, available: sku.availableStock })
        }
      }
    }
    page += 1
  } while (page <= totalPages)
  return [...candidates.entries()]
}
