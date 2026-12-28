/** 整单逐批核对，按件退回只清点指定规格。两者均按历史出库记录核算。 */
import type { AdminOrderResponse, DispatchLot, OrderLine, ReturnItem, TicketResponse } from '@liteshop/shared-types'

/** 数量省略或为零沿用整退，正数只允许清点申请的规格。 */
type ReturnScope = Pick<TicketResponse, 'skuId' | 'returnQuantity'>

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
export function originalLots(
  order: Pick<AdminOrderResponse, 'groups' | 'dispatchLots' | 'itemCount'>,
  ticket?: ReturnScope,
) {
  const requested = ticket?.returnQuantity ?? 0
  if (!Number.isInteger(requested) || requested < 0) return []
  const lines = new Map(order.groups.flatMap(group => group.items).map(line => [line.skuId, line]))
  const target = ticket && lines.get(ticket.skuId)
  if (requested && (!target || requested > (target.returnableQuantity ?? target.quantity))) return []
  const remaining = new Map([...lines].filter(([id]) => !requested || id === ticket?.skuId)
    .map(([id, item]) => [id, item.quantity]))
  const counts: LotCount[] = []
  let available = 0
  const seen = new Set<string>()
  for (const lot of order.dispatchLots ?? []) {
    if (requested && lot.skuId !== ticket?.skuId) continue
    const line = lines.get(lot.skuId)
    if (!line || !lot.lotNo || !Number.isInteger(lot.quantity) || lot.quantity < 1) return []
    const key = JSON.stringify([lot.skuId, lot.lotNo])
    const limit = lot.returnableQuantity ?? lot.quantity
    if (seen.has(key) || !Number.isInteger(limit) || limit < 0 || limit > lot.quantity) return []
    if (!requested && limit !== lot.quantity) return []
    seen.add(key)
    remaining.set(lot.skuId, (remaining.get(lot.skuId) ?? 0) - lot.quantity)
    available += limit
    // 按件时明确选择实际收到的批次，不能把默认的批次分配当成仓库签收。
    counts.push({ lot, line, rows: requested ? [] : [blankCount(lot.quantity)] })
  }
  if ([...remaining.values()].some(value => value !== 0)) return []
  if (requested) return available >= requested ? counts : []
  return available === order.itemCount ? counts : []
}

/** 仅日用品合格密封行可选择复入，销售资料和批次有效性还需服务端判定。 */
export function canRestock(line: OrderLine, condition: CountRow['condition']) {
  return line.department === 'DAILY' && !!line.returnPolicy?.trim() && condition === 'SEALED'
}

/** 同规格、批号、状态与处置合并为唯一组合，按批核对后才返回，任何异常整单中止。 */
export function inspectionItems(counts: LotCount[], ticket?: ReturnScope): ReturnItem[] | undefined {
  if (!counts.length) return
  const requested = ticket?.returnQuantity ?? 0
  const merged = new Map<string, ReturnItem>()
  let total = 0
  for (const { lot, line, rows } of counts) {
    if (lot.skuId !== line.skuId || (requested && lot.skuId !== ticket?.skuId)) return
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
    if (received > (lot.returnableQuantity ?? lot.quantity) || (!requested && received !== lot.quantity)) return
    total += received
  }
  if (!total || (requested && total !== requested)) return
  return [...merged.values()]
}
