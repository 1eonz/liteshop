/** 运营端只读取本店活动及统计，不请求或缓存个人领取记录。 */
import type { CampaignCreate, CampaignUpdate } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const campaignService = {
  /** 活动数量按服务端分页，关闭管理窗口后不再请求。 */
  list: (page: number, size: number) => request('listCampaigns', { query: { page, size } }),
  /** 限定日用品，活动生效与可领取份数以实际服务端结果为准。 */
  create: (body: CampaignCreate, id: string) => request('createCampaign', { body, header: writeHeader(id) }),
  /** 暂停与重新启用均需核对当前修订，不能重置累计发放量。 */
  update: (campaignId: string, body: CampaignUpdate, id: string) =>
    request('updateCampaign', { path: { campaignId }, body, header: writeHeader(id) }),
}
