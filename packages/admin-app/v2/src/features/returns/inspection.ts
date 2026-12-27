/** 校验每个出库批的清点结果，只有完整、合法的实收才能生成整单验收请求。 */
import type { AdminOrderResponse, DispatchLot, OrderLine, ReturnItem } from '@liteshop/shared-types'

/** 允许同规格同批号拆分多行；实物状态必须人工选择，默认不复入。 */
export interface CountRow {
  key: string
  quantity: number
  condition: ReturnItem['condition'] | ''
  restock: boolean
}

/** 绑定原始出库批次和对应原单行，避免运营手输后指向别的规格。 */
export interface LotCount {
  lot: DispatchLot
  line: OrderLine
  rows: CountRow[]
}

/** 新拆分的行不继承原行的密封状态或复入许可。 */
export function blankCount(quantity: number): CountRow {
  return { key: crypto.randomUUID(), quantity, condition: '', restock: false }
}

/** 未能关联完整原单行时拒绝登记，禁止从商品当前库存推算历史出库。 */
export function originalLots(order: Pick<AdminOrderResponse, 'groups' | 'dispatchLots' | 'itemCount'>) {
  const lines = new Map(order.groups.flatMap(group => group.items).map(line => [line.skuId, line]))
  const remaining = new Map([...lines].map(([id, item]) => [id, item.quantity]))
  const counts: LotCount[] = []
  for (const lot of order.dispatchLots ?? []) {
    const line = lines.get(lot.skuId)
    if (!line || !lot.lotNo || !Number.isInteger(lot.quantity) || lot.quantity < 1) return []
    remaining.set(lot.skuId, (remaining.get(lot.skuId) ?? 0) - lot.quantity)
    counts.push({ lot, line, rows: [blankCount(lot.quantity)] })
  }
  if ([...remaining.values()].some(value => value !== 0)) return []
  return counts.reduce((sum, entry) => sum + entry.lot.quantity, 0) === order.itemCount ? counts : []
}

/** 仅日用品合格密封行可选择复入，销售资料和批次有效性还需服务端判定。 */
export function canRestock(line: OrderLine, condition: CountRow['condition']) {
  return line.department === 'DAILY' && !!line.returnPolicy?.trim() && condition === 'SEALED'
}

/** 同规格、批号、状态与处置合并为唯一组合，按批核对后才返回，任何异常整单中止。 */
export function inspectionItems(counts: LotCount[]): ReturnItem[] | undefined {
  if (!counts.length) return
  const merged = new Map<string, ReturnItem>()
  for (const { lot, line, rows } of counts) {
    let received = 0
    for (const { quantity, condition, restock } of rows) {
      if (!condition || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return
      if (restock && !canRestock(line, condition)) return
      received += quantity
      const key = JSON.stringify([lot.skuId, lot.lotNo, condition, restock])
      const existing = merged.get(key)
      if (existing) existing.quantity += quantity
      else merged.set(key, { skuId: lot.skuId, lotNo: lot.lotNo, quantity, condition, restock })
    }
    if (received !== lot.quantity) return
  }
  return [...merged.values()]
}
