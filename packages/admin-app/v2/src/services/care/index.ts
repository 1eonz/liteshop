/** 原单经营服务独立读取，仅在运营人员主动打开时访问，不加入工作台预加载。 */
import type { CareCreate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const careService = {
  /** 读取当前原单的销售凭证、通知和人工登记。 */
  get: (orderId: string) => request('getOrderCare', { path: { orderId } }),
  /** 同一处理意图使用同一写入标识，后端复核通知归属和渠道授权。 */
  record: ({ orderId, body }: { orderId: string; body: CareCreate }, id: string) =>
    request('recordOrderCare', { path: { orderId }, body, header: writeHeader(id) }),
}
