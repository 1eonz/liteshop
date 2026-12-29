/** 营销规则录入独立于设备时区，金额按整数分提交，折扣按万分比表示应付比例。 */
import type { CampaignCreate } from '@liteshop/shared-types'
import { fieldValue } from '../../utils/form.ts'

/** 原生 datetime-local 不含时区。统一附上东八区，避免以操作者设备时区误算。 */
export function campaignTerms(kind: CampaignCreate['kind'], form: FormData): CampaignCreate {
  return {
    name: fieldValue(form, 'name'), kind,
    startsAt: fieldValue(form, 'startsAt') + ':00+08:00',
    endsAt: fieldValue(form, 'endsAt') + ':00+08:00',
    thresholdCents: Number(form.get('thresholdCents')), value: Number(form.get('value')),
    limit: Number(form.get('limit')),
  }
}

/** 仅配置优惠规则，不在浏览器推断实际订单使用资格。 */
export const campaignCopy = {
  title: '会员与营销', create: '创建活动', active: '已启用', inactive: '已暂停', enable: '启用活动', stop: '暂停活动',
  name: '活动名称', kind: '优惠类型', threshold: '门槛（分）', value: '减免（分）', rate: '应付比例（万分比，九折为 9000）',
  limit: '发放上限', start: '开始时间（北京时间）', end: '截止时间（北京时间）', term: '生效区间',
  kinds: { FIXED: '固定减免券', PERCENT: '折扣券', FULL_REDUCTION: '满减活动' },
  rule: '门槛 / 优惠', usage: '已领 / 占用 / 核销', empty: '本店暂无活动。', saved: '活动记录已更新。',
  scope: '仅限本店日用品，金额条件以结算报价为准。',
  invalidDate: '截止时间必须晚于开始时间。', invalidValue: '满减门槛必须高于减免金额。',
} as const
