/** 经营台接入新店后首先需要验证的构建、口令、时刻、计费和商品规则。 */
import { strict as assert } from 'node:assert'
import test from 'node:test'
import type { AdminSku, Department, FreightRule, SkuDraft } from '@liteshop/shared-types'
import { validPassword } from '../src/features/session/password.ts'
import { businessInput, businessInstant } from '../src/utils/businessTime.ts'
import { productDraft, skuDrafts, validSkus } from '../src/pages/products/draft.ts'
import { ruleRow, validRules } from '../src/pages/freight/rules.ts'
import { releaseOrigin } from '../src/release.ts'

/** 只接受域名根。不能将正式会话误配到开发机、含用户信息的 URL 或另一个路径。 */
test('正式构建来源须是单一 HTTPS 域名根', () => {
  assert.equal(releaseOrigin('https://api.example.org/'), 'https://api.example.org')
  for (const input of [
    undefined, '', 'http://api.example.org', 'https://127.0.0.1', 'https://[::1]', 'https://localhost',
    'https://a.local', 'https://a.localhost', 'https://api.example.org?shop=one', 'https://api.example.org/#/',
    'https://name@api.example.org', 'https://api.example.org/path', 'https://*.example.org', 'https://api.example.org:8443',
  ]) assert.throws(() => releaseOrigin(input))
})

/** 多字节字符不可按 JS 字符串长度代替服务端计算，超限不能截断后提交。 */
test('员工新密码同时满足字符下限与字节上限', () => {
  assert.equal(validPassword('密'.repeat(24)), true)
  assert.equal(validPassword('密'.repeat(25)), false)
  assert.equal(validPassword('字'.repeat(11)), false)
  assert.equal(validPassword(' '.repeat(12)), false)
  assert.equal(validPassword('a'.repeat(72)), true)
  assert.equal(validPassword('a'.repeat(73)), false)
  assert.equal(validPassword('a'.repeat(12) + '\0'), false)
})

/** 凌晨跨年后界面仍按北京时间，未修改值不丢弃许可原有秒以下精度。 */
test('截止时刻按东八区呈现和提交，保留原输入精度', () => {
  const original = '2028-12-31T16:00:00.123Z'
  assert.equal(businessInput(original), '2029-01-01T00:00:00')
  assert.equal(businessInput(null), '')
  assert.equal(businessInstant('2029-01-01T00:00', original), original)
  assert.equal(businessInstant('2029-01-01T00:01', original), '2029-01-01T00:01+08:00')
})

/** 设置新草稿时不复制库存和批次，编辑时必须沿用未删除规格的原编号。 */
test('增删规格后字段按稳定键绑定，零件预警有效', () => {
  const original: AdminSku = { id: 'prior', label: '已录', priceCents: 1, availableStock: 7, batches: [] }
  const form = new FormData()
  for (const key of ['draft', 'prior']) {
    form.set(key + '-label', key)
    form.set(key + '-price', '1290')
    form.set(key + '-grams', '420')
    form.set(key + '-threshold', '0')
  }
  form.set('instructions', '仅药品应保留说明书')
  form.set('approvalNo', '仅药品应保留批准信息')
  const skus = skuDrafts(form, [{ key: 'draft' }, { key: 'prior', source: original }])
  assert.equal(validSkus(skus), true)
  assert.deepEqual(skus[0], { label: 'draft', priceCents: 1290, weightGrams: 420, lowStockThreshold: 0 })
  assert.equal(skus[1]?.id, 'prior')
  assert.equal(productDraft(form, 'DAILY', skus).instructions, '')
  assert.equal(productDraft(form, 'PRIVATE', skus).approvalNo, '')
  assert.equal(productDraft(form, 'OTC', skus).approvalNo, form.get('approvalNo'))
})

/** 同名和异常数字须在本地拦截，禁止小数金额与缺失克重进入提交。 */
test('商品规格的数量、价格、重量和预警均为有界整数', () => {
  const normal: SkuDraft = { label: 'AA', priceCents: 1, weightGrams: 420, lowStockThreshold: 5 }
  assert.equal(validSkus([normal]), true)
  assert.equal(validSkus([]), false)
  assert.equal(validSkus([normal, { ...normal, label: ' aa ' }]), false)
  for (const patch of [{ label: ' ' }, { priceCents: 0 }, { priceCents: 1.5 }, { priceCents: 2147483648 },
    { weightGrams: 0 }, { weightGrams: NaN }, { lowStockThreshold: -1 }, { lowStockThreshold: 1000001 }]) {
    assert.equal(validSkus([{ ...normal, ...patch }]), false)
  }
})

/** 用可复用的整份三类规则检查新增覆盖时是否会影响其他监管类目。 */
function fee(department: Department, regions: string[] = [], mode: FreightRule['mode'] = 'COUNT'): FreightRule {
  return { department, regions, mode, firstUnits: 1, firstCents: 0, stepUnits: 1, stepCents: 0 }
}

/** 不同类目可共用省份，一个类目内不可重复；默认和暂未填写的省级规则语义不同。 */
test('运费默认规则、跨省覆盖、药品禁区和金额边界', () => {
  const departments: Department[] = ['DAILY', 'OTC', 'PRIVATE']
  const defaults = departments.map(key => ruleRow(fee(key)))
  const local = ruleRow(fee('DAILY', ['上海', '江苏'], 'WEIGHT'))
  assert.equal(validRules([...defaults, local, ruleRow(fee('OTC', ['上海']))]), true)
  assert.equal(validRules(defaults.slice(0, 2)), false)
  assert.equal(validRules([...defaults, ruleRow(fee('DAILY'))]), false)
  assert.equal(validRules([...defaults, ruleRow(fee('DAILY'), false)]), false)
  assert.equal(validRules([...defaults, local, ruleRow(fee('DAILY', ['上海']))]), false)
  assert.equal(validRules([...defaults, ruleRow(fee('DAILY', ['不存在']))]), false)
  assert.equal(validRules([...defaults, ruleRow(fee('OTC', ['青海']))]), false)
  assert.equal(validRules([...defaults, ruleRow(fee('OTC', ['青海'], 'BLOCK'))]), true)
  for (const patch of [{ firstUnits: 0 }, { stepUnits: 0 }, { firstCents: -1 }, { stepCents: 10000001 }]) {
    assert.equal(validRules([...defaults, ruleRow({ ...local.rule, ...patch })]), false)
  }
})
