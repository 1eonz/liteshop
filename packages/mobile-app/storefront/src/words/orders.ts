/** 订单进度、资金结果和服务进度互相独立。模拟入口只由本机条件启用。 */
export const orderWords = {
  statuses: {
    PENDING_PAYMENT: '待付款', PAID: '待发货', SHIPPED: '待收货', COMPLETED: '已完成', CANCELLED: '已取消',
  },
  payments: {
    UNPAID: '未支付', PENDING: '支付待核实', SUCCESS: '已支付', CLOSED: '支付已关闭', REFUNDING: '退款中', REFUNDED: '已退款',
  },
  shipping: { NOT_REQUIRED: '无需同步', PENDING: '正在同步', SYNCED: '已同步', FAILED: '需商家核实' },
  kinds: { SERVICE: '申请售后', QUALITY: '反馈质量问题', REFUND: '申请整单退款' },
  progress: { OPEN: '待处理', RESOLVED: '已处理', REJECTED: '已拒绝' },
  empty: '暂无相关订单', number: '订单号', detail: '查看订单', missing: '未找到可查看的订单。',
  // 订单状态更新可能移除最后一页。区分页码失效、筛选无匹配与新买家，避免误导用户再次下单。
  emptyPage: '本页订单已变动，返回第一页查看最新记录。',
  emptyStatus: '当前状态下没有订单，可查看其他状态。',
  emptyShop: '在本店下单后，可在这里查看订单进度。',
  firstPage: '返回第一页', showAll: '查看全部订单',
  receiver: '收货信息', delivery: '物流进度', sync: '微信物流', confirm: '确认收货', confirmAgain: '已经收到全部包裹',
  receiptQuestion: '请在核对所有包裹并确认收货后继续。', submitted: '已提交，正在核实。',
  receiptUnknown: '未收到有效的收货确认，请刷新原订单或联系门店。',
  pay: '微信支付', demoPay: '模拟支付', payAgain: '继续支付', cancel: '取消订单', cancelConfirm: '确认取消订单',
  cancelHint: '取消后将释放本单占用的库存。', payment: '支付结果', check: '查询结果',
  localTitle: '本地模拟支付', localHint: '仅用于演示，不会产生实际扣款。',
  outcomes: { SUCCESS: '模拟成功', CANCEL: '模拟取消', PENDING: '模拟待核实' },
  remaining: '剩余支付时间', timeout: '订单已到期，请查询原订单。',
  payUnknown: '正在确认支付结果。请勿重复付款，可按原订单查询。',
  refundUnknown: '正在核实原路退款结果，可按原订单查询进度。',
  payCancelled: '已取消本次支付，订单仍保留。', payUnavailable: '当前环境不能发起这笔支付。',
  priceChanged: '订单金额已调整，请核对最新明细与应付金额',
  orderList: '返回订单列表', created: '下单时间', history: '查看隐藏明细',
  service: '售后与质量反馈', status: '服务进度', line: '选择相关商品', issue: '问题描述',
  request: '提交申请', textRequired: '请简要描述需要门店处理的问题。', reply: '门店答复',
  helpHint: '请勿填写病历、证件号码或处方。最多 500 字。', submittedTicket: '已提交申请，可在下方查看处理进度。',
  complaint: '如遇质量问题，请保留相关凭证并及时反馈。', refundTotal: '整单原路退款金额',
  refundHint: '审批通过后将按整单金额原路退款。退款进度与门店答复分别更新。',
  returnRequest: '申请整单退回', confirmReturn: '确认申请整单退回', returnLine: '选择问题涉及的商品，退回范围仍为整单',
  returnHint: '请先联系门店确认交接方式和地点，保留原包装、封签和批次信息。所有包裹都需核验，仓库实收后再审核原路退款。',
  unitRequest: '申请按件退回', confirmUnits: '确认申请按件退回', quantity: '本次退回件数',
  unitHint: '请先联系门店确认交接方式和地点，保留原包装、封签和批次信息。仓库实收后按本次规格的成交价审核退款。该配送组商品全部退清时，一并退回该组实付运费。',
  // 仅以该规格未实收的剩余件数作为此次上限。
  remainingUnits: (count: number) => ' · 可退 ' + count + ' 件',
  // 确认时复述具体规格和件数，换项后必须重新确认。
  unitConsent: (title: string, label: string, count: number) =>
    '我确认仅退回' + title + ' · ' + label + '，共 ' + count + ' 件。',
  // 这里只显示申请数量，不代替仓库实收结果。
  requestedUnits: (count: number) => '按件退回 · 申请 ' + count + ' 件',
  thisRefund: '本次申请金额', verifiedAmount: '本次已退',
  refundResult: { verified: '本次退款已核实', rejected: '本次申请已拒绝，未退款', unverified: '本次退款尚未核实' },
  waitingReceipt: '仓库尚未验收，请先联系门店确认交接安排。', noReceipt: '暂无仓库实收记录',
  funds: '原单资金状态', queryService: '查询处理进度',
  deadline: '支付截止', total: '订单金额',
  steps: ['下单', '付款', '发货', '收货'],
  // 仅统计商家已登记的运单，不把运单数量当作签收数量。
  shipmentCount: (count: number) => '已登记 ' + count + ' 个包裹',
  // 按原单全部件数确认，包含当前查看范围之外的包裹。
  returnConsent: (count: number) => '我确认申请退回全部包裹，共 ' + count + ' 件。',
  // 只说明实收件数，不由仓配处理结果推断款项已退。
  received: (count: number) => '仓库已实收 ' + count + ' 件',
  hiddenTicket: '确认访问条件后可查看申请内容及答复。', amountReturned: '退款金额', refunded: '累计已退',
  minutes: (minutes: number, seconds: number) => minutes + ' 分 ' + seconds + ' 秒',
} as const;
