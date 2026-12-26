/** 将服务端已知操作翻译成运营用语，未配置的操作保留原标识供核查。 */
export const auditCopy = {
  intro: '按时间核对本店的业务变更。仅显示操作、资源引用和请求标识。',
  action: '操作类型',
  resource: '资源引用',
  empty: '暂无操作记录',
  clipboard: '复制请求标识',
  copied: '已复制请求标识',
  failed: '浏览器未允许复制，请选中请求标识手动复制。',
} as const

/** 身份服务在登录后独立记录 adminLogin，其他操作由业务回执或渠道复核写入。 */
export const auditLabels = new Map<string, string>([
  ['adminLogin', '运营账号登录'],
  ['updateSettings', '修改经营设置'], ['updateProduct', '调整商品上下架'],
  ['addBatch', '登记批次入库'], ['recallBatch', '召回库存批次'],
  ['createOrder', '创建订单'], ['cancelOrder', '取消订单'],
  ['startPayment', '发起支付'], ['simulatePayment', '模拟支付结果'],
  ['checkPayment', '核实支付'], ['paymentConfirmed', '确认收款'],
  ['readDeliveryAddress', '读取履约地址'], ['shipOrder', '登记发货'],
  ['checkShipping', '核对物流'], ['shippingPending', '物流待核实'],
  ['shippingSynced', '物流已同步'], ['shippingFailed', '物流同步失败'],
  ['confirmReceipt', '确认收货'], ['createTicket', '提交服务工单'],
  ['replyTicket', '处理服务工单'], ['refundConfirmed', '渠道确认退款'],
  ['lateRefundPending', '迟到款项待退款'], ['lateRefundConfirmed', '迟到款项已退款'],
  ['chargeNeedsReview', '收款需人工核实'], ['checkExpiredOrder', '核查超时订单'],
])
