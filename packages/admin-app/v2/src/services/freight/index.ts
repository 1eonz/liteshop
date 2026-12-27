/** 运费采用独立版本，保存完整三类默认和地区覆盖。 */
import type { FreightUpdate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const freightService = {
  /** 查询本店生效的规则及对应版本。 */
  get: () => request('getFreight', {}),
  /** 版本冲突时不得覆盖新配置，需重新核实。 */
  save: (body: FreightUpdate, id: string) => request('updateFreight', { body, header: writeHeader(id) }),
}
