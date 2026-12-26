/** 覆盖运营写入最容易产生重复提交或误判的业务边界。 */
import test from 'node:test'
import assert from 'node:assert/strict'
import type { AdminOrderResponse, Shipment, TicketResponse } from '@liteshop/shared-types'
import { compact, mayShip, needsShippingCheck, shipmentProblem } from '../src/features/orders/shipping.ts'
import { ticketPolicy } from '../src/features/tickets/policy.ts'
import { businessDate, lotStatus, stockProblem, stockTotals } from '../src/pages/products/inventory.ts'
import { nextIntent, outcomeUnknown } from '../src/hooks/writeIntent.ts'
import { RequestError } from '../src/services/http/protocol.ts'

/** 超时后不能把同一笔出库解释为另一笔新提交；改参数则必须换号。 */
test('未决写入沿用请求号，更换订单或业务参数则换号', () => {
  const first = nextIntent(undefined, { orderId: 'A', tracking: '01' })
  assert.equal(nextIntent(first, { orderId: 'A', tracking: '01' }).id, first.id)
  assert.notEqual(nextIntent(first, { orderId: 'B', tracking: '01' }).id, first.id)
  assert.notEqual(nextIntent(first, { orderId: 'A', tracking: '02' }).id, first.id)
  for (const status of [0, 408, 429, 500, 502]) assert.equal(outcomeUnknown(new RequestError('', status)), true)
  for (const status of [400, 403, 409, 422]) assert.equal(outcomeUnknown(new RequestError('', status)), false)
  assert.equal(outcomeUnknown(new Error()), true)
})

/** 门店效期按东八区零点切换，跨月、跨年时不能错开一个自然日。 */
test('入库和临期停售使用同一营业日边界', () => {
  const midnight = Date.parse('2026-12-31T16:00:00Z')
  assert.equal(businessDate(0, midnight - 1), '2026-12-31')
  assert.equal(businessDate(0, midnight), '2027-01-01')
  const sample = { lotNo: 'A', quantity: 1, expiresOn: '2027-01-31' }
  assert.equal(stockProblem(sample, midnight), 'invalidExpiry')
  assert.equal(stockProblem({ ...sample, expiresOn: '2027-02-01' }, midnight), undefined)
  assert.equal(stockProblem({ ...sample, lotNo: '   ' }, midnight), 'invalidLot')
  for (const quantity of [0, -1, 0.9, 1_000_001]) {
    assert.equal(stockProblem({ ...sample, quantity }, midnight), 'invalidQuantity')
  }
  assert.equal(lotStatus({ recalled: false, expiresOn: '2026-12-31' }, midnight), 'expired')
  assert.equal(lotStatus({ recalled: false, expiresOn: '2027-01-31' }, midnight), 'near')
  assert.equal(lotStatus({ recalled: false, expiresOn: '2027-02-01' }, midnight), 'availableLot')
  assert.equal(lotStatus({ recalled: true, expiresOn: '2027-02-01' }, midnight), 'recalled')
})

/** 召回批号可能仍锁定已付订单，实物减锁定并不等于可售。 */
test('实物和锁定按批次合计，可售沿用服务端裁剪', () => {
  const batch = { id: 'b', lotNo: 'B', physical: 12, locked: 2, recalled: true, expiresOn: '2030-01-01' }
  const result = stockTotals({ batches: [batch, { ...batch, id: 'c', recalled: false }], availableStock: 10 })
  assert.deepEqual(result, { physical: 24, locked: 4, available: 10 })
})

/** 同公司别名和扫描枪空格不能成为绕过重复运单检查的条件。 */
test('物流别名及单号大小写统一判重，保留前导零', () => {
  const one: Shipment = { department: 'DAILY', carrier: '顺 丰 速 运', trackingNo: 'sf 001' }
  const two: Shipment = { department: 'OTC', carrier: 'sf', trackingNo: 'SF001' }
  assert.equal(shipmentProblem([one, two]), 'duplicate')
  assert.equal(shipmentProblem([one, { ...two, carrier: '中通' }]), undefined)
  assert.equal(shipmentProblem([one, { ...two, trackingNo: '  ' }]), 'invalid')
  assert.equal(shipmentProblem([]), 'invalid')
  assert.equal(compact(' 00 1\n0 '), '0010')
})

/** 用最小契约片段说明只有明确可发且没有已登记包裹时可查看完整收件资料。 */
test('发货授权和物流同步相互隔离', () => {
  const order: Parameters<typeof mayShip>[0] = {
    canShip: true, status: 'PAID', paymentStatus: 'SUCCESS', holdReason: '', shipments: [],
    deliveryAddress: { name: '', phone: '', province: '', city: '', district: '', detail: '' },
    groups: [{ department: 'DAILY', packaging: '', freightCents: 0, items: [] }],
  }
  assert.equal(mayShip(order), true)
  assert.equal(mayShip({ ...order, canShip: false }), false)
  assert.equal(mayShip({ ...order, holdReason: '暂停' }), false)
  assert.equal(mayShip({ ...order, deliveryAddress: null }), false)
  assert.equal(mayShip({ ...order, status: 'SHIPPED' }), false)
  assert.equal(mayShip({ ...order, paymentStatus: 'REFUNDING' }), false)
  assert.equal(needsShippingCheck({ status: 'SHIPPED', shippingSync: 'FAILED' }), true)
  assert.equal(needsShippingCheck({ status: 'SHIPPED', shippingSync: 'PENDING' }), true)
  assert.equal(needsShippingCheck({ status: 'SHIPPED', shippingSync: 'SYNCED' }), false)
  assert.equal(needsShippingCheck({ status: 'PAID', shippingSync: 'PENDING' }), false)
})

/** 质量问题与退款状态正交，未结退款不能用普通回复结束。 */
test('退款只适用未发货、已核实付款且尚待处理的原单申请', () => {
  const order: Pick<AdminOrderResponse, 'id' | 'status' | 'paymentStatus' | 'shipments'> =
    { id: 'o', status: 'PAID', paymentStatus: 'SUCCESS', shipments: [] }
  const ticket: Pick<TicketResponse, 'kind' | 'status' | 'orderId'> =
    { kind: 'REFUND', status: 'OPEN', orderId: 'o' }
  assert.equal(ticketPolicy(ticket, order).canRefund, true)
  assert.equal(ticketPolicy(ticket, order).canReply, false)
  assert.equal(ticketPolicy({ ...ticket, orderId: 'other' }, order).canRefund, false)
  assert.equal(ticketPolicy({ ...ticket, status: 'RESOLVED' }, order).canRefund, false)
  assert.equal(ticketPolicy(ticket, { ...order, status: 'SHIPPED' }).canRefund, false)
  const pending: typeof order = { ...order, paymentStatus: 'REFUNDING' }
  assert.equal(ticketPolicy(ticket, pending).editable, false)
  assert.equal(ticketPolicy({ ...ticket, kind: 'QUALITY' }, pending).canReply, true)
  assert.equal(ticketPolicy({ ...ticket, kind: 'SERVICE' }, order).canRefund, false)
})
