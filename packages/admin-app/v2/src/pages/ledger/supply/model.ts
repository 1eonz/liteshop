/** 根据本次确认的快照组装提交字段。主仓占用量、实物和仓间变化均由服务端再次核对。 */
import type { PurchaseResponse, PurchaseUpdate, StockMoveCreate, WarehouseBalance } from '@liteshop/shared-types'
import { fieldValue } from '../../../utils/form.ts'

/** 只发送当前操作适用的字段，避免上一种操作的批次或退货数量被误用。 */
export function purchaseAction(order: PurchaseResponse, action: PurchaseUpdate['action'], form: FormData): PurchaseUpdate {
  const revision = order.revision
  if (action === 'RECEIVE') {
    return { revision, action, lotNo: fieldValue(form, 'lotNo'), expiresOn: fieldValue(form, 'expiresOn') }
  }
  const reason = fieldValue(form, 'reason')
  if (action === 'CANCEL') return { revision, action, reason }
  return { revision, action, reason, quantity: Number(form.get('quantity')) }
}

/** 盘点为绝对值，调拨为移出数量。保留开窗时看到的实物数量，禁止重试时自动换成新数。 */
export function moveAction(batchId: string, source: WarehouseBalance, action: StockMoveCreate['action'], form: FormData): StockMoveCreate {
  return {
    batchId, action, warehouseId: source.warehouseId, expected: source.physical,
    reason: fieldValue(form, 'reason'), quantity: Number(form.get('quantity')),
    ...(action === 'TRANSFER' ? { targetId: fieldValue(form, 'targetId') } : {}),
  }
}
