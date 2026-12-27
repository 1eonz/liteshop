/** 按单店记账日核对账单。比较写入复查记录，不会影响原交易资金和库存。 */
import type { ApiRequest, StatementCreate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'
import { RequestError } from '../http/protocol'

export const fundService = {
  /** 返回本店指定记账日的实际入账与退款，分页独立。 */
  list: (query: ApiRequest<'listFunds'>['query']) => request('listFunds', { query }),
  /** 只有未查询到核对记录的 404 表示尚未核对，不能把其他失败当成无差异。 */
  latest(day: string) {
    return request('getStatement', { query: { day } }).catch((error: unknown) => {
      if (error instanceof RequestError && error.status === 404) return null
      throw error
    })
  },
  /** 整日输入一次提交，不接收商户整份原账单。 */
  compare: (body: StatementCreate, id: string) =>
    request('compareStatement', { body, header: writeHeader(id) }),
}
