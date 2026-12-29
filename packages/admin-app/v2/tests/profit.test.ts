/** 校验整单物流与规格单位成本独立更新，不能将未填写的分摊值覆盖成零。 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { costChange } from '../src/pages/funds/profit.ts'

/** 明确的免费配送可以记零，未填写单价时不得传递规格号。 */
test('物流和规格成本区分留空与零元，保留原始修订号', () => {
  const line = { skuId: 'daily', revision: 7 }
  const form = new FormData()
  form.set('reason', '复核')
  form.set('shippingCents', '0')
  assert.deepEqual(costChange(line, form), { reason: '复核', revision: 7, shippingCents: 0 })
  form.set('shippingCents', '')
  form.set('unitCents', '1600')
  assert.deepEqual(costChange(line, form), { ...line, reason: '复核', unitCents: 1600 })
})
