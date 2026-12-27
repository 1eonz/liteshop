/** 微信小程序专项。在独立回环实例上驱动本机包和示例发布包，身份、收银台及渠道均为离线替身。 */
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { output } from '../support/paths.mjs'
import { withSandbox } from '../support/sandbox.mjs'
import { createOrder, pay } from './purchase.mjs'
import { runMini, until } from './runtime.mjs'

/** 对真实输入控件派发事件。点击插画下的清空操作只能重新检索一次，不能触发登录或年龄确认。 */
async function restoreResults(mini) {
  const field = mini.tree().find(item => item.node.cl?.includes('guide-search__input'))
  const value = 'sample-empty-query'
  await mini.emit(field.node, 'input', { value, cursor: value.length })
  await mini.see('没有找到商品')
  assert.ok(mini.tree().some(item => item.node.cl?.includes('shop-empty__image')))
  const before = mini.state.calls.length
  await mini.tap('清空搜索')
  await mini.see('云柔洁面巾')
  await mini.idle()
  assert.deepEqual(mini.state.calls.slice(before), ['listProducts'])
  assert.ok(!mini.has('没有找到商品') && !mini.has('清空搜索'))
  assert.equal(mini.state.storage.size, 0)
}

/** 先在首页恢复精选，再在日常护理内恢复本类。未主动声明前不会加载私密专区。 */
async function browseCatalog(mini) {
  await mini.visit('pages/home/index')
  await mini.see('云柔洁面巾')
  await restoreResults(mini)
  assert.ok(mini.has('精选商品'))
  await mini.visit('pages/catalog/index')
  await mini.tap('日常护理')
  await mini.see('云柔洁面巾')
  await restoreResults(mini)
  assert.ok(!mini.has('温感按摩器') && !mini.has('维生素片'))
  assert.ok(!mini.state.calls.includes('confirmAge') && !mini.state.logins)
}

/** 下单后将两件商品的单价从 2190 改为 1990 分，原运费 600 分。旧金额点击不能创建微信预支付。 */
async function acceptPrice(api, mini) {
  const number = await createOrder(mini)
  const orders = await api.admin('listAdminOrders')
  assert.equal(orders.total, 1)
  const { id } = orders.list[0]
  const order = await api.admin('getAdminOrder', { id })
  assert.equal(order.orderNo, number)
  assert.equal(order.totalCents, 4980)
  const { skuId } = order.groups[0].items[0]
  const changed = await api.admin('changeOrder', { id, body: {
    revision: order.revision, action: 'PRICE', reason: '本机调价验证', skuId, priceCents: 1990,
  } })
  assert.equal(changed.totalCents, 4580)
  await mini.tap('微信支付')
  await mini.see('订单金额已调整')
  assert.ok(mini.has('45.80') && mini.has(number))
  assert.ok(!mini.state.calls.includes('startPayment') && !mini.state.cashiers)
  assert.deepEqual(await api.control('counters'), [1, 0, 0])
  // 旧价点击仍受 800 毫秒防抖约束。重新确认后复用正常购买里的取消、继续支付与入账断言。
  await delay(850)
  await pay(mini, number)
  assert.equal((await api.admin('getAdminOrder', { id })).totalCents, 4580)
  return id
}

/** 订单还在运输中。首次点取消，不创建工单。第二次须明确确认整单数量才允许提交。 */
async function requestWholeReturn(mini) {
  await mini.tap('刷新')
  await mini.see('待收货')
  await mini.tap('申请整单退回')
  await mini.see('我确认申请退回全部包裹，共 2 件')
  assert.ok(!mini.find('确认申请整单退回'))
  await mini.tap('取消')
  assert.ok(!mini.state.calls.includes('createTicket'))
  await mini.tap('申请整单退回')
  await mini.see('问题描述')
  const field = mini.tree().find(item => item.node.cl?.includes('order-support__message'))
  const value = '本机样品办理整退'
  await mini.emit(field.node, 'input', { value, cursor: value.length })
  await mini.tap('我确认申请退回全部包裹')
  await mini.tap('确认申请整单退回')
  await mini.see('仓库尚未验收')
  assert.equal(mini.state.calls.filter(name => name === 'createTicket').length, 1)
}

/** 仓库按原出库批次逐件验收。一件封装完好复入，一件开封隔离。实收本身不能改变资金状态。 */
async function inspectDelivery(api, mini, delivery, ticket) {
  const items = delivery.dispatchLots.flatMap(lot =>
    Array.from({ length: lot.quantity }, () => ({ ...lot, quantity: 1, condition: 'SEALED', restock: true })))
  assert.equal(items.length, 2)
  items[1].condition = 'OPENED'
  items[1].restock = false
  const receipt = await api.admin('inspectReturn', { id: ticket.id, body: { items, evidence: 'LOCAL-41-A' } })
  assert.deepEqual([receipt.received, receipt.restocked, receipt.quarantined], [2, 1, 1])
  await mini.tap('查询处理进度')
  await mini.see('仓库已实收 2 件')
  assert.ok(mini.content().replaceAll(/\s/g, '').includes('原单资金状态·已支付') && !mini.has('已退款'))
}

/** 退款回执丢失时保持未决。按原退款单补查成功后，既要显示精确实退金额，也要保留货单已交运事实。 */
async function recoverRefund(api, mini, id, refund) {
  await api.control('drop-refund')
  await api.admin('replyTicket', { ...refund, status: 502 })
  await mini.tap('查询处理进度')
  await mini.see('退款中')
  await mini.see('正在核实原路退款结果')
  assert.ok(!mini.has('已退款'))
  await api.control('reconcile')
  await mini.tap('查询处理进度')
  const text = () => mini.content().replaceAll(/\s/g, '')
  await until(() => text().includes('原单资金状态·已退款'))
  await mini.idle()
  const final = await api.admin('getAdminOrder', { id })
  assert.deepEqual([final.paymentStatus, final.status, final.totalCents], ['REFUNDED', 'SHIPPED', 4580])
  assert.ok(text().includes('退款金额¥45.80') && mini.has('仓库已实收 2 件') && !mini.has('退款中'))
  // 一次登录交换、一次预支付、一次物流上报。退款只提交一次，也只补查一次。
  assert.deepEqual(await api.control('counters'), [1, 1, 1])
  assert.deepEqual(await api.control('refund-counts'), [1, 1])
  assert.equal(mini.state.storage.size, 0)
}

/** 买家始终使用小程序原单。运营方在同一店独立发货和核账，未经验收先尝试退款必须被拒绝。 */
async function handleShippedOrder(api, mini) {
  const id = await acceptPrice(api, mini)
  const shipments = [{ department: 'DAILY', carrier: 'SF', trackingNo: 'SFLOCAL41A' }]
  const delivery = await api.admin('shipOrder', { id, body: { shipments } })
  assert.equal(delivery.status, 'SHIPPED')
  await requestWholeReturn(mini)
  const { tickets } = await api.admin('getAdminOrder', { id })
  assert.equal(tickets.length, 1)
  const [ticket] = tickets
  assert.ok(ticket.returnRequested)
  const refund = { id: ticket.id, body: { action: 'REFUND', reply: '本机合成退款核验' } }
  await api.admin('replyTicket', { ...refund, status: 409 })
  assert.deepEqual(await api.control('refund-counts'), [0, 0])
  await inspectDelivery(api, mini, delivery, ticket)
  await recoverRefund(api, mini, id, refund)
}

/** 两种构建使用不同的地址和宿主模式，各启动独立服务，避免本地模拟交易误入微信路径。 */
async function main() {
  await withSandbox(false, api => runMini(api, output.mini, browseCatalog))
  console.log('通过 微信本机包首页及分类检索恢复')
  await withSandbox(true, api => runMini(api, output.wechat, mini => handleShippedOrder(api, mini)))
  console.log('通过 微信示例发布包调价重付、整退验收与退款补查')
}

/** 失败时只保留测试源码行号，禁止断言原文或第三方堆栈带出任何会话、收件与交易资料。 */
function reportMiniFailure(error) {
  const frames = [...String(error?.stack).matchAll(/tests[\\/]e2e[\\/]v2[\\/]([\w./\\-]+\.mjs:\d+:\d+)/g)]
  console.error('微信专项未通过', frames.slice(0, 6).map(item => item[1]).join(' ← '))
  process.exitCode = 1
}

process.on('unhandledRejection', reportMiniFailure)
process.on('uncaughtException', reportMiniFailure)
main().catch(reportMiniFailure)
