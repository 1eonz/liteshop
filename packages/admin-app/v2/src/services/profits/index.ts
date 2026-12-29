/** 财务按本店原单成本核算。控制台不能自行修改成交价、实付或退款记录。 */
import type { ApiRequest, CostUpdate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const profitService = {
  /** 返回当前页明细和全筛选汇总。 */
  report: (query: ApiRequest<'getProfitReport'>['query']) => request('getProfitReport', { query }),
  /** 按原单版本写入仅由本次复核确定的成本。 */
  save: (orderId: string, body: CostUpdate, id: string) =>
    request('updateOrderCosts', { path: { orderId }, body, header: writeHeader(id) }),
}
