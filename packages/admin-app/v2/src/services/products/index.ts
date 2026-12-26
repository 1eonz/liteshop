/** 商品后台只开放经营契约列明的发布、入库和召回动作。 */
import type { ApiRequest, ProductUpdate, RecallCreate, StockCreate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const productService = {
  /** 按全店商品名和分类分页，关键词只作为 API 查询参数传输。 */
  list: (query: ApiRequest<'listAdminProducts'>['query']) => request('listAdminProducts', { query }),

  /** 上下架携带商品版本，避免入库或召回更新被旧表单覆盖。 */
  publish({ productId, body }: { productId: string, body: ProductUpdate }, id: string) {
    return request('updateProduct', { path: { productId }, body, header: writeHeader(id) })
  },

  /** 按规格新增批次，重复批号不会转为库存累加。 */
  receive({ skuId, body }: { skuId: string, body: StockCreate }, id: string) {
    return request('addBatch', { path: { skuId }, body, header: writeHeader(id) })
  },

  /** 召回返回的订单引用仅用于本店详情请求，无需写入浏览器历史。 */
  recall({ batchId, body }: { batchId: string, body: RecallCreate }, id: string) {
    return request('recallBatch', { path: { batchId }, body, header: writeHeader(id) })
  },
}
