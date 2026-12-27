/** 计件、计重及禁运提示。报价与已成交订单使用不同生效规则。 */
export const copy = {
  intro: '每类保留一条默认规则。同类目的省级规则优先，同一省份不可重复。',
  latest: '当前版本', add: '新增省级规则', remove: '移除规则', base: '默认规则', coverage: '覆盖地区',
  types: { COUNT: '按件', WEIGHT: '按重量', BLOCK: '禁运' },
  mode: '配送方式', firstCount: '首段（件）', stepCount: '续段（件）',
  firstWeight: '首段（克）', stepWeight: '续段（克）', firstPrice: '首段费（分）', stepPrice: '续段费（分）',
  hint: '续段不足一段按一段收取。重量缺失不能按克计费。非处方药在西藏、青海、新疆始终禁运。',
  invalid: '请核对覆盖地区和阶梯费率。每条省级规则至少选择一个省份，药品储运禁区只可选禁运。',
  confirm: '确认使旧报价失效。已下单的运费不变，新禁运范围会阻止未履约交易。',
  saved: '运费规则已保存。', save: '保存运费规则', discard: '放弃修改',
} as const
