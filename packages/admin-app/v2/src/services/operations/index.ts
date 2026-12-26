/** 运营概览与审计只读入口。总数与金额一律取服务端的本店统计。 */
import type { ApiRequest } from '@liteshop/shared-types'
import { request } from '../http'

export const operationsService = {
  /** 拉取当前门店汇总，不能由分页结果估计全店数。 */
  summary: () => request('getSummary', {}),
  /** 审计记录只包含契约允许的操作与资源标识。 */
  audit: (query: ApiRequest<'listAudit'>['query']) => request('listAudit', { query }),
}
