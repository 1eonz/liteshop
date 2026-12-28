/** 将服务端已知操作翻译成运营用语，未配置的操作保留原标识供核查。 */
export const auditCopy = {
  intro: '按时间核对本店的业务变更。核对操作者、变更摘要和请求标识。',
  operator: '操作员', change: '变更摘要',
  action: '操作类型',
  resource: '资源引用',
  empty: '暂无操作记录',
  clipboard: '复制请求标识',
  copied: '已复制请求标识',
  failed: '浏览器未允许复制，请选中请求标识手动复制。',
} as const

/** 身份服务在登录后独立记录 adminLogin，其他操作由业务回执或渠道复核写入。 */
export const auditLabels = new Map<string, string>([
  ['createStaff', '新增员工'], ['updateStaff', '调整员工'], ['changePassword', '修改密码'],
  ['updateStoreProfile', '更新经营档案'], ['updateFreight', '更新运费'],
  ['updateStorePages', '商城装修'],
  ['createCategory', '创建分类'], ['updateCategory', '更新分类'],
  ['createProduct', '新建商品'], ['updateProductDraft', '修改商品草稿'], ['archiveProduct', '归档或恢复商品'],
  ['changeOrder', '变更订单'], ['inspectReturn', '登记实收'], ['compareStatement', '核对账单'],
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
