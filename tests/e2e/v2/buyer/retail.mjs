/** 本地 H5 下单后让真实运营台办理售后。每个场景以单独的浏览器上下文与订单相互核账。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { inspect, inspectStorage } from '../support/ui.mjs'
import { login, logout, ship } from '../operator/actions.mjs'
import { recallLot } from '../operator/recall.mjs'
import { buyer, checkout } from './checkout.mjs'

/** 从买家原订单发起服务，按工单类型选择商品。整单原路退必须复核全部金额，投诉仅回复。 */
async function service(api, open, ui, order, kind) {
  const refund = kind === 'REFUND'
  const description = refund ? '批次需复核，申请退回' : '本机测试包装问题'
  const reply = refund ? '按原单全部退回' : '已登记并跟进'
  await ui.press(refund ? '申请整单退款' : '反馈质量问题')
  await ui.see('提交申请')
  await ui.press(refund ? '维生素片' : '温感按摩器')
  await ui.page.locator('textarea:visible').fill(description)
  await ui.press('提交申请')
  await ui.see('待处理')
  await inspect(ui.page)
  const tickets = (await api.admin('listTickets')).list
  assert.equal(tickets.length, 1)
  assert.equal(tickets[0].kind, kind)
  await open('operator', async (page, network) => {
    const operator = await login(api, page)
    const { dialog, click, see } = operator
    await click('查看工单')
    await see('工单详情')
    await expect(dialog()).toContainText(description)
    await dialog().locator('textarea').fill(reply)
    if (refund) {
      await click('整单原路退款')
      await see('核对整单退款')
      await expect(dialog()).toContainText(order.orderNo)
      await expect(dialog()).toContainText('192.40')
      await click('确认整单退款')
      await see('已退款')
    } else {
      await click('答复并完成')
    }
    await see('已处理')
    assert.equal(network.count('replyTicket'), 1)
    await click('关闭', dialog())
    await logout(operator)
  })
  await ui.press('刷新')
  await ui.see('已处理')
  assert.ok((await ui.body()).includes(reply))
}

/** 撤回后原单的总额仍可核账，但历史受限商品、规格、质量问题及答复不能残留。 */
async function hideHistory(ui) {
  await ui.press('退出专区')
  await ui.see('查看隐藏明细')
  const text = await ui.body()
  assert.ok(text.includes('¥192.40'))
  assert.ok(!/温感按摩器|轻巧款|本机测试包装|已登记并跟进/.test(text))
  await inspectStorage(ui.page)
}

/** 三个包裹完整出库。首次提交丢包后重试必须命中同一订单，签收后仍能对历史私密商品投诉。 */
export async function retail({ open, api }) {
  await open('buyer', async (page, network) => {
    await page.clock.install()
    const ui = buyer(page)
    const order = await checkout(api, ui, network, true)
    await open('operator', async (desktop, traffic) => {
      const operator = await login(api, desktop)
      await ship(operator, traffic, order.orderNo, ['DAILY', 'PRIVATE', 'OTC'])
      await logoutAfterShip(operator)
    })
    const read = () => api.admin('getAdminOrder', { id: order.id })
    const dispatched = await read()
    assert.ok(!dispatched.canShip && !dispatched.deliveryAddress)
    assert.equal(dispatched.shipments.length, 3)
    await ui.press('刷新')
    await ui.see('待收货')
    await ui.press('确认收货')
    await ui.press('已经收到全部包裹')
    await ui.see('已完成')
    assert.equal((await read()).status, 'COMPLETED')
    await hideHistory(ui)
    await ui.press('查看隐藏明细')
    await ui.press('确认已满')
    await expect.poll(async () => (await ui.body()).includes('温感按摩器')).toBe(true)
    await service(api, open, ui, order, 'QUALITY')
    await hideHistory(ui)
    assert.equal(network.count('createTicket'), 1)
  })
}

/** 发货后退出工作台，验证查看明细结束后可主动清理运营会话。 */
async function logoutAfterShip(ui) {
  await ui.click('关闭', ui.dialog())
  await logout(ui)
}

/** 药品召回后整单停发。买家和运营台确认退款后，独立核对资金、订单和库存。 */
export async function recall({ open, api }) {
  await open('buyer', async (page, network) => {
    const ui = buyer(page)
    const order = await checkout(api, ui, network)
    const verifyStock = await recallLot(api, open, order)
    await ui.press('刷新')
    await expect.poll(async () => (await ui.body()).includes('原分配批次不可用')).toBe(true)
    await service(api, open, ui, order, 'REFUND')
    await ui.see('已退款')
    await ui.see('已取消')
    assert.ok((await ui.body()).includes('¥192.40'))
    assert.equal(network.count('createTicket'), 1)
    const current = await api.admin('getAdminOrder', { id: order.id })
    assert.equal(current.status, 'CANCELLED')
    assert.equal(current.paymentStatus, 'REFUNDED')
    assert.equal(current.shipments.length, 0)
    assert.equal((await api.admin('getSummary')).paidCents, 0)
    await verifyStock()
    await inspectStorage(page)
  })
}
