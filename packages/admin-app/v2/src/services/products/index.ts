/** 商品领域统一处理分类、草稿、发布和批次，所有写入沿用同一意图头。 */
import type {
  ApiRequest, CategoryCreate, CategoryUpdate, ProductCreate, ProductDraftUpdate,
  ProductUpdate, ProductArchiveUpdate, RecallCreate, StockCreate,
} from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

/** 服务入口通过资源号区分新建和带版本的更新。 */
type CategoryWrite = { body: CategoryCreate } | { categoryId: string, body: CategoryUpdate }

/** 只有更新稿可以传入版本，库存单独进行维护。 */
type ProductWrite = { body: ProductCreate } | { productId: string, body: ProductDraftUpdate }

export const productService = {
  /** 列出本店所有启用和停用的展示分类，供编辑与筛选复用。 */
  categories: () => request('listAdminCategories', {}),
  /** 分类属于固定监管类目，编辑时不能变化。 */
  saveCategory(input: CategoryWrite, id: string) {
    const header = writeHeader(id)
    if ('categoryId' in input) {
      return request('updateCategory', { header, path: { categoryId: input.categoryId }, body: input.body })
    }
    return request('createCategory', { header, body: input.body })
  },
  /** 整稿提交，保留原规格 id 并让服务端确认是否存在不能移除的引用。 */
  saveDraft(input: ProductWrite, id: string) {
    const header = writeHeader(id)
    if ('productId' in input) {
      return request('updateProductDraft', { header, path: { productId: input.productId }, body: input.body })
    }
    return request('createProduct', { header, body: input.body })
  },
  /** 归档与恢复都要求未上架。 */
  archive({ productId, body }: { productId: string, body: ProductArchiveUpdate }, id: string) {
    return request('archiveProduct', { header: writeHeader(id), path: { productId }, body })
  },
  /** 按本店原单和规格查询批次流水。 */
  ledger: (query: ApiRequest<'listInventory'>['query']) => request('listInventory', { query }),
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
