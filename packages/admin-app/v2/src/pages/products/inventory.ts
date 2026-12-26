/** 批次展示和录入预检。库存是否能分配仍以服务端 availableStock 与交易复核为准。 */
import type { AdminSku, StockBatch, StockCreate } from '@liteshop/shared-types'

// 门店按东八区自然日计算，30 天临期边界日同样停止销售。
const BUSINESS_OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const NEAR_DAYS = 30

/** 返回营业日及偏移后的 YYYY-MM-DD，不受后台操作者所在时区影响。 */
export function businessDate(days = 0, now = Date.now()) {
  return new Date(now + BUSINESS_OFFSET_MS + days * DAY_MS).toISOString().slice(0, 10)
}

/** 召回优先于效期提示，日期列仍保留原有效期以便追查。 */
export function lotStatus(batch: Pick<StockBatch, 'recalled' | 'expiresOn'>, now = Date.now()) {
  if (batch.recalled) return 'recalled'
  if (batch.expiresOn < businessDate(0, now)) return 'expired'
  if (batch.expiresOn <= businessDate(NEAR_DAYS, now)) return 'near'
  return 'availableLot'
}

/** 按规格列出在库与锁定总量，可售必须取接口值，不能简单相减。 */
export function stockTotals(sku: Pick<AdminSku, 'batches' | 'availableStock'>) {
  const physical = sku.batches.reduce((total, lot) => total + lot.physical, 0)
  const locked = sku.batches.reduce((total, lot) => total + lot.locked, 0)
  return { physical, locked, available: sku.availableStock }
}

/** 原生日期框先校验日历格式，此处补充业务边界，不为失败自动修改批号或到期日。 */
export function stockProblem(input: StockCreate, now = Date.now()) {
  if (!input.lotNo.trim() || input.lotNo.length > 48) return 'invalidLot'
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 1_000_000) return 'invalidQuantity'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expiresOn)
    || input.expiresOn <= businessDate(NEAR_DAYS, now)) return 'invalidExpiry'
}
