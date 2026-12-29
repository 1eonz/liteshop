/** 不依赖操作人电脑的时区，按北京时间保存活动时间与整数折扣。 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { campaignTerms } from '../src/pages/settings/campaign.ts'

/** 同一活动跨越午夜，九折必须传 9000，不能误作减免 9000 分。 */
test('活动创建保留营业时区和万分比，零门槛有效', () => {
  const form = new FormData()
  const entries = { name: '日用品', startsAt: '2026-12-29T22:50', endsAt: '2026-12-30T01:00',
    thresholdCents: '0', value: '9000', limit: '20' }
  for (const [key, value] of Object.entries(entries)) form.set(key, value)
  assert.deepEqual(campaignTerms('PERCENT', form), {
    name: '日用品', kind: 'PERCENT', startsAt: '2026-12-29T22:50:00+08:00', endsAt: '2026-12-30T01:00:00+08:00',
    thresholdCents: 0, value: 9000, limit: 20,
  })
})
