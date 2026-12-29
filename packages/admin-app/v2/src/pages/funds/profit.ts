/** 成本登记只提交填写过的项。零元属于明确成本，空白代表不修改。 */
import type { CostUpdate, ProfitLine } from '@liteshop/shared-types'
import { fieldValue } from '../../utils/form.ts'

/** 只在编辑本规格单价时携带规格号。物流为整单支出，不能把报表行的分摊金额回填为整单成本。 */
export function costChange(line: Pick<ProfitLine, 'skuId' | 'revision'>, form: FormData): CostUpdate {
  const unit = fieldValue(form, 'unitCents')
  const shipping = fieldValue(form, 'shippingCents')
  return {
    revision: line.revision, reason: fieldValue(form, 'reason'),
    ...(unit ? { skuId: line.skuId, unitCents: Number(unit) } : {}),
    ...(shipping ? { shippingCents: Number(shipping) } : {}),
  }
}

/** 报表金额仅用于核算，缺少实际成本的行不能显示为零利润。 */
export const profitCopy = {
  open: '利润分析', day: '收款日', order: '订单编号', product: '商品编号', query: '查询利润',
  pending: '待核', missing: '待核行数', productLine: '商品与规格', remaining: '成交 / 退回',
  paidCents: '已收', refundedCents: '已退', freightCents: '买家运费', shippingCents: '物流支出',
  costCents: '商品成本', profitCents: '毛利', update: '登记成本', empty: '当日没有匹配的收款记录。',
  unit: '本规格单位成本（分）', shipping: '整单物流支出（分）', reason: '成本调整依据',
  hint: '收退金额含买家运费。明细中的物流支出按规格分摊。金额为全部筛选行汇总，未结算。',
  unchanged: '金额留空保留原值，零表示确认无成本。', saved: '已登记成本。',
} as const
