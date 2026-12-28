/** 只汇总服务端返回的记账日。金额用整数分，收款和退款保持独立，不用净额替代任一流水。 */
import type { ReportResponse } from '@liteshop/shared-types'

/** 收退款共用最高单日金额作比例上界，空账期与全零账期都保留零值。 */
export function summarizeReport(days: ReportResponse['days']) {
  let paid = 0
  let refunded = 0
  let peak = 0
  let orders = 0
  for (const row of days) {
    paid += row.paidCents
    refunded += row.refundCents
    orders += row.orderCount
    peak = Math.max(peak, row.paidCents, row.refundCents)
  }
  return { paid, refunded, orders, peak }
}
