/** 订单变更、实收、退款和逐日核账分开验证，不用任一环节的成功替代另一环节。 */
import { strict as assert } from 'node:assert'
import test from 'node:test'
import type { AdminOrderResponse, OrderLine, TicketResponse } from '@liteshop/shared-types'
import { changeOptions, orderPatch, reducedTotal } from '../src/features/orders/adjustment.ts'
import { blankCount, inspectionItems, originalLots } from '../src/features/returns/inspection.ts'
import { ticketPolicy, ticketResult } from '../src/features/tickets/policy.ts'
import { scopedOrder } from '../src/features/orders/shipping.ts'
import { HEADER, parseStatement } from '../src/pages/funds/statement.ts'

const sampleLine: OrderLine = {
  skuId: 's', productId: 'p', department: 'DAILY', title: '日用', skuLabel: '小袋',
  imageKey: 'cotton', priceCents: 1290, quantity: 3, returnPolicy: '合格密封可复入',
}

/** 两批分配同一规格，选择未支付/已付款等状态时用显式覆盖保持测试意图清晰。 */
function sampleOrder(): AdminOrderResponse {
  return {
    id: 'o', orderNo: 'O', revision: 1, createdAt: '', expiresAt: '2099-01-01T00:00:00Z',
    status: 'PENDING_PAYMENT', paymentStatus: 'UNPAID', itemCount: 3,
    subtotalCents: 3870, freightCents: 900, totalCents: 4770, canShip: false,
    deliveryAddress: null, batchNumbers: ['A', 'B'], shipments: [], tickets: [], receiverSummary: '',
    shippingSync: 'NOT_REQUIRED', canPay: false, canCancel: false, canConfirm: false, canRequestService: false,
    holdReason: '', receiptMode: 'DISABLED', merchantTradeNo: '',
    groups: [{ department: 'DAILY', packaging: '', freightCents: 900, items: [sampleLine] }],
    dispatchLots: [{ skuId: 's', lotNo: 'A', quantity: 2 }, { skuId: 's', lotNo: 'B', quantity: 1 }],
  }
}

/** 同一原单的工单查看与仓配出库共用服务，地址只允许进入有效的出库详情缓存。 */
test('拒收错单，非发货用途和暂停发货的详情清除收件信息', () => {
  const order = sampleOrder()
  order.status = 'PAID'
  order.paymentStatus = 'SUCCESS'
  order.deliveryAddress = { name: '样例', phone: '', province: '', city: '', district: '', detail: '' }
  order.receiverSummary = '样**'
  order.canShip = true
  assert.throws(() => scopedOrder('other', order, true))
  assert.equal(scopedOrder(order.id, order, true).deliveryAddress, order.deliveryAddress)
  const ticket = scopedOrder(order.id, order)
  assert.equal(ticket.receiverSummary, '')
  assert.equal(ticket.deliveryAddress, null)
  assert.equal(ticket.canShip, false)
  assert.equal(scopedOrder(order.id, { ...order, holdReason: '待复核' }, true).deliveryAddress, null)
  assert.ok(order.deliveryAddress)
})

/** 同一原单可能先有驳回，再有新申请。已拒绝的工单不得被标成退款中。 */
test('关闭工单以自身处理结果和资金状态分别显示', () => {
  const ticket = { status: 'REJECTED', kind: 'REFUND', orderId: 'o' } as const
  const order = { ...sampleOrder(), paymentStatus: 'REFUNDING' } as const
  assert.equal(ticketPolicy(ticket, order).pending, false)
  assert.equal(ticketResult(ticket, order.paymentStatus), 'rejected')
  const resolved = { ...ticket, status: 'RESOLVED' } as const
  assert.equal(ticketPolicy(resolved, order).pending, true)
  assert.equal(ticketResult(resolved, 'SUCCESS'), 'refundReview')
  assert.equal(ticketResult(resolved, 'REFUNDED'), 'refundVerified')
  assert.equal(ticketResult({ ...resolved, kind: 'QUALITY' }, 'REFUNDED'), 'resolved')
})

/** 修改不同操作时不能把前一表单的收件资料或金额附加到备注、取消等请求。 */
test('降价按整行件数减价，保留运费，已尝试支付的在途单不可改价', () => {
  const order = sampleOrder()
  const form = new FormData()
  form.set('name', '不应提交')
  form.set('reason', '核对差价')
  form.set('priceCents', '1190')
  assert.equal(reducedTotal(order.totalCents, sampleLine, 1190), 4470)
  for (const cents of [0, 1290, 2000, 1.5]) assert.equal(reducedTotal(order.totalCents, sampleLine, cents), undefined)
  assert.deepEqual(orderPatch(order, 'PRICE', form, sampleLine),
    { action: 'PRICE', revision: 1, reason: '核对差价', skuId: 's', priceCents: 1190 })
  assert.deepEqual(orderPatch(order, 'NOTE', form), { action: 'NOTE', revision: 1, reason: '核对差价' })
  assert.deepEqual(changeOptions({ ...order, paymentStatus: 'PENDING' }), ['NOTE'])
  assert.deepEqual(changeOptions({ ...order, revision: undefined }), [])
  assert.ok(!changeOptions(order, Date.parse(order.expiresAt)).includes('PRICE'))
  assert.ok(!changeOptions({ ...order, status: 'SHIPPED' }).includes('ADDRESS'))
})

/** 同批两件可拆两种处置；相同四元组会合并，不能生成服务端拒收的重复项。 */
test('两批三件清点、合并和隔离均保留原批号', () => {
  const counts = originalLots(sampleOrder())
  const [first, second] = counts
  assert.ok(first && second)
  assert.equal(inspectionItems(counts), undefined)
  first.rows = [
    { ...blankCount(1), condition: 'OPENED' },
    { ...blankCount(1), condition: 'SEALED', restock: true },
  ]
  second.rows = [{ ...blankCount(1), condition: 'SEALED', restock: true }]
  const items = inspectionItems(counts)
  assert.equal(items?.length, 3)
  assert.equal(items?.filter(row => row.restock).length, 2)
  first.rows[0] = { ...blankCount(1), condition: 'SEALED', restock: true }
  const merged = inspectionItems(counts)
  assert.deepEqual(merged?.map(item => [item.lotNo, item.quantity]), [['A', 2], ['B', 1]])
  first.rows.pop()
  assert.equal(inspectionItems(counts), undefined)
})

/** 数量总和正确仍须逐批匹配，开封、破损、私密品、药品和未知历史退货条款都不能复入。 */
test('实收缺少批次、数量不符和不合格复入整单拦截', () => {
  const order = sampleOrder()
  assert.deepEqual(originalLots({ ...order, itemCount: 4 }), [])
  assert.deepEqual(originalLots({ ...order, dispatchLots: [] }), [])
  const [first] = originalLots(order)
  assert.ok(first)
  first.rows = [{ ...blankCount(2), condition: 'SEALED', restock: true }]
  for (const patch of [{ department: 'OTC' }, { department: 'PRIVATE' }, { returnPolicy: '' }] as const) {
    assert.equal(inspectionItems([{ ...first, line: { ...first.line, ...patch } }]), undefined)
  }
  for (const condition of ['DAMAGED', 'OPENED'] as const) {
    first.rows = [{ ...blankCount(2), condition, restock: true }]
    assert.equal(inspectionItems([first]), undefined)
  }
})

/** 交运后退款需要整单实收且凭证对应当前申请，不能通过再次拒绝清除已登记的实物。 */
test('已交运退款仅在完整实收后可确认，未决退款不能重提', () => {
  const order = sampleOrder()
  order.status = 'COMPLETED'
  order.paymentStatus = 'SUCCESS'
  order.shipments = [{ department: 'DAILY', carrier: '测试', trackingNo: 'TEST' }]
  const ticket: TicketResponse = {
    id: 't', orderId: 'o', skuId: 's', kind: 'REFUND', status: 'OPEN', returnRequested: true,
    description: '', reply: '', createdAt: '',
  }
  assert.equal(ticketPolicy(ticket, order).canRefund, false)
  ticket.inspection = { ticketId: 't', id: 'r', received: 3, restocked: 2, quarantined: 1, createdAt: '' }
  assert.equal(ticketPolicy(ticket, order).canRefund, true)
  assert.equal(ticketPolicy(ticket, order).canReject, false)
  assert.equal(ticketPolicy({ ...ticket, id: 'other' }, order).canRefund, false)
  assert.equal(ticketPolicy(ticket, { ...order, itemCount: 5 }).canRefund, false)
  assert.equal(ticketPolicy(ticket, { ...order, paymentStatus: 'REFUNDING' }).canRefund, false)
})

/** 既往实收不可重复处理，按件时批号必须主动勾选，提交不得夹带原批可退上限。 */
test('按件退回逐批限制可退件数，允许多批和同批分次处置', () => {
  const order = sampleOrder()
  const ticket = { skuId: 's', returnQuantity: 2 }
  const [lot] = order.dispatchLots ?? []
  assert.ok(lot)
  lot.returnableQuantity = 1
  const counts = originalLots(order, ticket)
  const [first, second] = counts
  assert.ok(first && second)
  assert.equal(inspectionItems(counts, ticket), undefined)
  first.rows = [{ ...blankCount(2), condition: 'SEALED' }]
  assert.equal(inspectionItems(counts, ticket), undefined)
  first.rows = [{ ...blankCount(1), condition: 'SEALED' }]
  assert.equal(inspectionItems(counts, ticket), undefined)
  second.rows = [{ ...blankCount(1), condition: 'DAMAGED' }]
  assert.deepEqual(inspectionItems(counts, ticket), [
    { skuId: 's', lotNo: 'A', quantity: 1, condition: 'SEALED', restock: false },
    { skuId: 's', lotNo: 'B', quantity: 1, condition: 'DAMAGED', restock: false },
  ])
  assert.equal(inspectionItems(counts, { ...ticket, skuId: 'other' }), undefined)
  assert.deepEqual(originalLots(order, { ...ticket, returnQuantity: 0 }), [])
  lot.returnableQuantity = 0
  assert.deepEqual(originalLots(order, ticket), [])
  assert.equal(originalLots(order, { ...ticket, returnQuantity: 1 }).length, 2)
})

/** 当前工单资金与整单资金独立，后一次申请进入未决时前一次仍应显示已退。 */
test('按件实收允许按申请金额退款，历史核实结果不受后续未决影响', () => {
  const order = sampleOrder()
  order.status = 'SHIPPED'
  order.paymentStatus = 'SUCCESS'
  order.shipments = [{ department: 'DAILY', carrier: '测试', trackingNo: 'T' }]
  order.refundedCents = 1290
  const ticket: TicketResponse = {
    id: 't', orderId: 'o', skuId: 's', kind: 'REFUND', status: 'OPEN', returnRequested: true,
    description: '', reply: '', createdAt: '', returnQuantity: 1, refundCents: 1290, refundVerified: false,
    inspection: { ticketId: 't', id: 'r', received: 1, restocked: 0, quarantined: 1, createdAt: '' },
  }
  assert.equal(ticketPolicy(ticket, order).canRefund, true)
  assert.equal(ticketPolicy(ticket, order).canReject, false)
  for (const refundCents of [undefined, 0, 3481]) {
    assert.equal(ticketPolicy({ ...ticket, refundCents }, order).canRefund, false)
  }
  assert.equal(ticketPolicy({ ...ticket, returnQuantity: 2 }, order).canRefund, false)
  ticket.status = 'RESOLVED'
  ticket.refundVerified = true
  assert.equal(ticketResult(ticket, 'SUCCESS'), 'refundVerified')
  assert.equal(ticketResult(ticket, 'REFUNDING'), 'refundVerified')
  assert.equal(ticketPolicy(ticket, { ...order, paymentStatus: 'REFUNDING' }).pending, false)
})

/** 导入只接受本店标准行，商户单号和渠道流水按方向分别去重。 */
test('日账支持带表头、空渠道账和跨方向同号，拒绝空白及畸形行', () => {
  assert.deepEqual(parseStatement(HEADER), { entries: [] })
  const row = 'CHARGE,REF-1,TX_1,100'
  assert.deepEqual(parseStatement('\uFEFF' + HEADER + '\r\n' + row + '\r\nREFUND,REF-1,TX_1,1\r\n'), {
    entries: [
      { kind: 'CHARGE', reference: 'REF-1', channelId: 'TX_1', amountCents: 100 },
      { kind: 'REFUND', reference: 'REF-1', channelId: 'TX_1', amountCents: 1 },
    ],
  })
  for (const invalid of ['', 'IN,A,B,1', 'CHARGE,,B,1', 'CHARGE,A,,1', row + ',额外列',
    'CHARGE,A,B,0', 'CHARGE,A,B,-3', 'CHARGE,A,B,1.5', 'CHARGE,A,B,2147483648', 'CHARGE,A,B,1e2']) {
    assert.deepEqual(parseStatement(invalid), { problem: 'invalid', line: 1 })
  }
  for (const duplicate of [row, 'CHARGE,REF-1,B,1', 'CHARGE,A,TX_1,1']) {
    assert.deepEqual(parseStatement(row + '\n' + duplicate), { problem: 'duplicate', line: 2 })
  }
})

/** 每次只允许一份完整标准日账，行数超过限制必须整体拒绝，不能静默截断。 */
test('标准行上限 5000，超出一行拒绝比较', () => {
  const full = Array.from({ length: 5000 }, (_, index) => 'CHARGE,R' + index + ',C' + index + ',1').join('\n')
  const preview = parseStatement(full)
  assert.ok('entries' in preview && preview.entries.length === 5000)
  assert.deepEqual(parseStatement(full + '\nCHARGE,extra,other,1'), { problem: 'tooLarge', line: 0 })
})
