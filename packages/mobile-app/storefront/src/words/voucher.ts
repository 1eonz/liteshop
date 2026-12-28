/** 凭证只复述成交记录。缺少批号、厂家或批准资料时不作推断。 */
export const voucherWords = {
  show: '查看销售凭证',
  hide: '收起销售凭证',
  title: '销售凭证',
  note: '仅供核对本次交易，不能代替发票。',
  shop: '销售门店',
  paidAt: '支付时间',
  paid: '原单实付',
  lots: '出库批号',
  manufacturer: '生产企业',
  approval: '批准资料',
  missing: '未留存',
  beforeDispatch: '尚未出库',
} as const;
