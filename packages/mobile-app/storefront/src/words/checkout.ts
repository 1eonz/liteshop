/** 报价、确认与履约清单用语，费用以本次服务端报价和订单快照为准。 */
export const checkoutWords = {
  empty: '尚未选择商品，或当前选择已失效。请重新选购。',
  quote: '核算运费与总额', quoteAgain: '重新核算', beforeQuote: '核算后可查看每组商品、包装与运费。',
  quoteUntil: '报价有效至', quoteExpired: '本次报价已过期，请重新核算并确认。',
  changeAddress: '更换收货地址', freight: '运费', subtotal: '商品金额', total: '合计', due: '应付',
  privateConsent: '我已了解中性外箱和第三方记录的披露范围。拆封后不适用无理由退换，质量投诉不受影响。',
  otcConsent: '我已阅读药品说明和警示，了解药品将独立包装配送，非质量问题不退换。',
  consentHint: '请分别确认适用的包装、使用与退换条件。',
  submit: '提交订单', unknown: '暂时未能确认是否下单。请先查看我的订单，未找到时可用原信息重试。',
  retry: '重试原提交', verify: '查看我的订单', package: '包裹', review: '核对商品与费用',
  stale: '商品、库存或配送条件可能已发生变化。请重新核算或返回调整选择。',
  // 单件克重仅作运费核对，整单费用由服务端按履约组确定。
  perUnitWeight: (grams: number) => '单件重量 ' + grams + ' 克',
} as const;
