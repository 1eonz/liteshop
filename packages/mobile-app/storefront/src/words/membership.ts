/** 会员和结算共用的活动名称与说明。优惠数值和状态均来自当前门店。 */
export const memberWords = {
  title: '会员与优惠券', hide: '收起会员权益', join: '自愿加入本店会员', leave: '退出会员',
  leaveConfirm: '确认退出本店会员', leaveNote: '退出后无法使用本店会员权益，请核对未完成订单。',
  rule: '仅限本店日用品，每单可选一项优惠。商品净实付每满 1 元累计 1 积分，退款后重新核算。',
  claim: '领取优惠券', empty: '本店暂无可领活动', until: '有效期至', since: '开始时间',
  pick: '选择本店优惠', remove: '不使用优惠', use: '使用并重新核算', unavailable: '暂无符合条件的权益',
  discount: '本行已减', net: '本行实付', total: '本单已优惠', subtotal: '优惠后商品金额',
  status: { AVAILABLE: '可领取', CLAIMED: '已领取', RESERVED: '已锁定', USED: '已使用', ENDED: '已结束' },
  direct: '满减活动', recalculate: '优惠已变更，请重新核算金额。', close: '收起优惠',
  // 积分由服务器根据已核实交易计算，不视作可抵扣的现金余额。
  points: (count: number) => '本店积分 ' + count,
  threshold: (text: string) => '满 ' + text + ' ',
  reduction: (text: string) => '减 ' + text,
  // 服务端以应付比例万分数表示折扣，例如 8500 表示 8.5 折。
  percent: (value: number) => value / 1000 + ' 折',
} as const;
