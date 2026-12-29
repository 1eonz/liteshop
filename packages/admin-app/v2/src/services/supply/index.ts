/** 本店采购与分仓接口。写操作均由表单传入同一业务意图的请求标识。 */
import type { PurchaseCreate, PurchaseUpdate, StockMoveCreate, SupplyUpdate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const supplyService = {
  /** 档案可见字段由当前岗位决定。 */
  read: () => request('getSupply', {}),
  /** 新建和修改档案使用同一入口，编辑时携带已有版本。 */
  save: (body: SupplyUpdate, id: string) => request('updateSupply', { body, header: writeHeader(id) }),
  /** 读取分页采购单，仓配账号不接收价格与供应商详情。 */
  list: (page: number, size: number) => request('listPurchases', { query: { page, size } }),
  /** 单规格采购只创建待入库单。 */
  create: (body: PurchaseCreate, id: string) => request('createPurchase', { body, header: writeHeader(id) }),
  /** 原单锁定修订后按批收货、取消或采购退货。 */
  update: (purchaseId: string, body: PurchaseUpdate, id: string) =>
    request('updatePurchase', { path: { purchaseId }, body, header: writeHeader(id) }),
  /** 仓位实物和流水共用同一批次快照。 */
  balances: (batchId: string, page: number, size: number) =>
    request('listStockMoves', { query: { batchId, page, size } }),
  /** 提交盘点绝对数或调拨移出数，不在客户端预先调整库存。 */
  move: (body: StockMoveCreate, id: string) => request('createStockMove', { body, header: writeHeader(id) }),
}
