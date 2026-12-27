/** 真实编译的微信程序和运营台处理同一笔模拟交易，并独立核对 API 与离线平台统计。 */
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { login, logout, ship } from '../operator/actions.mjs'
import { createOrder, pay } from './purchase.mjs'
import { runMini, until } from './runtime.mjs'

/** 从微信原生能力到买家确认收货。取消收货不应发出确认，第二次必须通过平台查证。 */
export async function fulfill({ api, open, build }) {
  await runMini(api, build.wechat, async mini => {
    const number = await createOrder(mini)
    await pay(mini, number)
    await open('operator', async (page, network) => {
      const ui = await login(api, page)
      await ship(ui, network, number, ['DAILY'])
      await ui.see('已同步')
      await api.control('received')
      await mini.tap('刷新')
      await mini.see('确认收货')
      assert.ok(mini.has('已同步') && mini.has('SFFAKE1'))
      const reads = () => mini.state.calls.filter(name => name === 'getShop').length
      const initial = reads()
      await mini.tap('确认收货')
      await until(() => mini.state.receipts === 1 && reads() > initial && mini.find('确认收货'))
      assert.ok(mini.has('未收到有效的收货确认'))
      assert.ok(mini.has('待收货') && !mini.state.calls.includes('confirmReceipt'))
      // 业务层对两次收货有一秒防抖。等待的是两次主动操作的间隔，平台返回仍以界面状态为准。
      await delay(1050)
      await mini.tap('确认收货')
      await mini.see('已完成')
      assert.equal(mini.state.receipts, 2)
      assert.equal(mini.state.calls.filter(op => op === 'confirmReceipt').length, 1)
      assert.ok(!mini.has('确认收货'))
      await ui.click('重新查单')
      await ui.see('已完成')
      await ui.click('关闭')
      await ui.see('暂无待发货订单')
      await logout(ui)
    })
  })
  const orders = (await api.admin('listAdminOrders')).list
  assert.equal(orders.length, 1)
  const order = await api.admin('getAdminOrder', { id: orders[0].id })
  assert.deepEqual([order.status, order.paymentStatus, order.shippingSync], ['COMPLETED', 'SUCCESS', 'SYNCED'])
  assert.equal(order.shipments.length, 1)
  assert.equal(order.totalCents, 4980)
  assert.ok(!order.canShip && !order.deliveryAddress)
  const summary = await api.admin('getSummary')
  assert.deepEqual([summary.paidCents, summary.orderCount, summary.pendingShipment], [4980, 1, 0])
  assert.deepEqual(await api.control('counters'), [1, 1, 1])
}

/** 首次登录被拒和地址授权被拒不能自动重放，手填后只生成一次未付款订单。 */
export async function decline({ api, build }) {
  await runMini(api, build.wechat, async mini => {
    mini.state.refuse = true
    await createOrder(mini)
    assert.equal(mini.state.calls.filter(op => op === 'createOrder').length, 1)
  })
  assert.deepEqual(await api.control('counters'), [1, 0, 0])
}
