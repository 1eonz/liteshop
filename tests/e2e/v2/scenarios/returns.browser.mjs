/** 同一原单贯穿买家、店长、仓配、客服和财务。以商品件数、实重和整数分独立计算各阶段金额。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { buyer } from '../buyer/checkout.mjs'
import { ship } from '../operator/actions.mjs'
import { checkReport, reconcileMoney } from '../operator/books.mjs'
import { staffSessions } from '../operator/staff.mjs'
import {
  checkSupport, configureFreight, inspectLots, reducePrice, settleRefund, traceInventory,
} from '../operator/fulfillment.mjs'
import { inspect, inspectStorage } from '../support/ui.mjs'

export const title = '旧报价拒绝、按重运费、改单再付、两批实收和原单全退'

/** 模拟买家从首页直购四件 60 抽洁面巾，不写入地址簿。初次合计 4 × 1690 + 600 = 7360 分。 */
async function initialQuote(ui) {
  await ui.tab('我的')
  await ui.press('本地模拟登录')
  await ui.see('退出登录')
  await ui.tab('首页')
  await ui.press('云柔洁面巾')
  await ui.press('选择规格')
  await ui.dialog().waitFor()
  for (let i = 0; i < 3; i++) await ui.press('+', ui.dialog())
  await ui.press('立即购买', ui.dialog())
  await ui.see('核算运费与总额')
  const fields = [
    ['填写收货人姓名', '手填测试'], ['11 位手机号码', '13000000000'], ['省、直辖市或自治区', '浙江省'],
    ['填写城市', '杭州市'], ['填写区县', '西湖区'], ['街道、门牌号及房间号', '测试路 01 号'],
  ]
  for (const [name, value] of fields) {
    await ui.page.getByPlaceholder(name, { exact: true }).filter({ visible: true }).fill(value)
  }
  await ui.press('核算运费与总额')
  await ui.see('单件重量 100 克')
  await ui.see('应付 ¥73.60')
}

/** 运费调整后带旧报价提交不可产生订单。重新核算保留本次收件输入，按 900 分运费重新确认。 */
async function requote(api, ui, network) {
  await ui.press('提交订单')
  await ui.see('重新核算')
  assert.equal((await api.admin('listAdminOrders')).total, 0)
  await ui.press('重新核算')
  await ui.press('核算运费与总额')
  await ui.see('运费 ¥9.00')
  await ui.see('应付 ¥76.60')
  await ui.press('提交订单')
  await ui.see('模拟支付')
  assert.equal(network.count('createOrder'), 2)
  assert.equal(network.count('createQuote'), 2)
  const orders = await api.admin('listAdminOrders')
  assert.equal(orders.total, 1)
  const order = await api.admin('getAdminOrder', { id: orders.list[0].id })
  assert.deepEqual([order.subtotalCents, order.freightCents, order.totalCents], [6760, 900, 7660])
  return order
}

/** 首次点击的金额已失效，必须读回原单并让买家再次确认，不能直接创建支付请求。 */
async function payNewTotal(ui, network) {
  await ui.press('模拟支付')
  await ui.press('模拟成功')
  await ui.see('订单金额已调整，请核对最新明细与应付金额 ¥52.96')
  assert.equal(network.count('startPayment'), 0)
  await ui.page.clock.fastForward(850)
  await ui.press('模拟支付')
  await ui.press('模拟成功')
  await ui.see('已支付')
  assert.equal(network.count('startPayment'), 1)
  assert.equal(network.count('simulatePayment'), 1)
}

/** 买家先签收，再主动请求全部退回。退出表单无写入，未确认件数不能提交。 */
async function requestReturn(ui, network) {
  await ui.press('刷新')
  await ui.see('待收货')
  await ui.press('确认收货')
  await ui.press('已经收到全部包裹')
  await ui.see('已完成')
  await ui.press('申请整单退回')
  await expect(ui.item('确认申请整单退回')).toBeDisabled()
  await ui.press('取消')
  assert.equal(network.count('createTicket'), 0)
  await ui.press('申请整单退回')
  await ui.page.locator('textarea:visible').fill('本轮实收核验')
  await ui.press('我确认申请退回全部包裹，共 4 件')
  await ui.press('确认申请整单退回')
  await ui.see('仓库尚未验收，请先联系门店确认交接安排。')
  assert.equal(network.count('createTicket'), 1)
  await inspect(ui.page)
}

/** 只在当前测试实例切换角色。每一步通过实际界面操作后，从独立只读会话核对原单和库存。 */
export async function run(context) {
  const { api, open } = context
  const enter = await staffSessions(context, ['MANAGER', 'WAREHOUSE', 'SUPPORT', 'FINANCE'])
  await open('buyer', async (page, network) => {
    await page.clock.install()
    const ui = buyer(page)
    await initialQuote(ui)
    await enter('MANAGER', configureFreight)
    const order = await requote(api, ui, network)
    await enter('MANAGER', (staff, traffic) => reducePrice(staff, traffic, order))
    const start = Date.now()
    await payNewTotal(ui, network)
    await enter('MANAGER', (staff, traffic) => checkReport(staff, traffic, false))
    await enter('WAREHOUSE', async (staff, traffic) => {
      await staff.nav('订单与履约')
      await ship(staff, traffic, order.orderNo, ['DAILY'])
    })
    await requestReturn(ui, network)
    await enter('SUPPORT', checkSupport)
    await enter('WAREHOUSE', inspectLots)
    await ui.press('查询处理进度')
    await expect.poll(async () => (await ui.body()).includes('仓库已实收 4 件')).toBe(true)
    await ui.see('原单资金状态 · 已支付')
    const query = { orderId: order.id }
    const movements = await api.admin('listInventory', { query })
    assert.equal(movements.total, 9)
    assert.equal(movements.list.reduce((count, row) => count + row.physicalDelta, 0), -1)
    assert.equal(movements.list.reduce((count, row) => count + row.lockedDelta, 0), 0)
    await enter('FINANCE', async (staff, traffic) => {
      await settleRefund(staff, traffic)
      await reconcileMoney(api, staff, traffic, order.id, start)
    })
    await ui.press('查询处理进度')
    await ui.see('原单资金状态 · 已退款')
    await ui.see('退款金额 ¥52.96')
    await inspectStorage(page)
    const final = await api.admin('getAdminOrder', { id: order.id })
    assert.deepEqual([final.status, final.paymentStatus, final.totalCents], ['COMPLETED', 'REFUNDED', 5296])
    assert.deepEqual(await api.admin('listInventory', { query }), movements)
    await enter('MANAGER', (staff, traffic) => checkReport(staff, traffic, true))
    await enter('WAREHOUSE', staff => traceInventory(staff, order))
  })
}
