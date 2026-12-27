/** 编辑态明确区分默认和未选省份的覆盖规则，杜绝空地区被误写成第二条默认。 */
import type { Department, FreightRule } from '@liteshop/shared-types'

export const regions = [
  '北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '上海', '江苏', '浙江',
  '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '重庆',
  '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆',
]
export const remote = ['西藏', '青海', '新疆']

/** key 只供编辑器稳定绑定，禁止随业务字段提交。 */
export interface RuleRow {
  key: string
  base: boolean
  rule: FreightRule
}

/** 快照中只有默认规则的地区为空，新增覆盖时显式标记非默认。 */
export function ruleRow(rule: FreightRule, base = !rule.regions.length): RuleRow {
  return { key: crypto.randomUUID(), rule, base }
}

/** 按类目检查默认数、重复和非法区域、药品禁区、整数单位及金额。 */
export function validRules(rows: RuleRow[]) {
  const defaults = new Set<Department>()
  const seen = new Set<string>()
  for (const { base, rule } of rows) {
    if (base !== !rule.regions.length) return false
    if (base && defaults.has(rule.department)) return false
    if (base) defaults.add(rule.department)
    for (const province of rule.regions) {
      const key = rule.department + '/' + province
      if (!regions.includes(province) || seen.has(key)) return false
      if (rule.department === 'OTC' && remote.includes(province) && rule.mode !== 'BLOCK') return false
      seen.add(key)
    }
    if (![rule.firstUnits, rule.stepUnits].every(n => Number.isInteger(n) && n > 0 && n <= 1_000_000)) return false
    if (![rule.firstCents, rule.stepCents].every(n => Number.isInteger(n) && n >= 0 && n <= 10_000_000)) return false
  }
  return defaults.size === 3 && rows.length <= 96
}
