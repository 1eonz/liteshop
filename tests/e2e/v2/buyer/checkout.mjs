/** 本机 H5 混单基线。由真实购物车、报价、声明、下单和模拟支付生成订单，供履约和召回分别核验。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { disconnectAfterCommit, inspect, inspectStorage, screen } from '../support/ui.mjs'

/** 自绘分类栏和商品卡片的无障碍名称可能包含包装、价格和操作前缀，按可见标签定位。 */
export function buyer(page) {
  const ui = screen(page)
  const item = (label, host = page) => host.locator('button:visible, [role="button"]:visible').filter({ hasText: label }).last()
  const press = (label, host) => item(label, host).click()
  const section = name => press(name, page.locator('.guide-shortcuts:visible'))
  return { ...ui, item, press, section }
}

/** 首次点击只选规格。用键盘取消再开启时，底页恢复滚动和焦点，购物车不能提前收到写入。 */
async function addProduct(ui, network, name, cancelFirst = false) {
  const { page, press, dialog, see, item } = ui
  await press(name)
  await see('立即购买')
  const before = network.count('setCartItem')
  await press('加入购物车')
  await dialog().waitFor()
  if (cancelFirst) {
    await inspect(page)
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await expect(item('加入购物车')).toBeFocused()
    assert.equal(await page.locator('.taro_page:visible').last().evaluate(el => el.style.overflowY === 'hidden'), false)
    await press('加入购物车')
  }
  await dialog().waitFor()
  assert.equal(network.count('setCartItem'), before)
  await press('加入购物车', dialog())
  await see('已加入购物车')
  assert.equal(network.count('setCartItem'), before + 1)
  await press('回首页')
  await page.locator('.guide-shortcuts:visible').waitFor()
}

/** 只在浏览器中填写本机示例收件信息，不将地址、口令或提交内容带入终端、快照和追踪文件。 */
async function quote(ui) {
  const { page, press, see, item, body } = ui
  await see('核算运费与总额')
  const fields = [
    ['填写收货人姓名', '手填测试'], ['11 位手机号码', '13000000000'], ['省、直辖市或自治区', '浙江省'],
    ['填写城市', '杭州市'], ['填写区县', '西湖区'], ['街道、门牌号及房间号', '测试路 01 号'],
  ]
  for (const [name, value] of fields) await page.getByPlaceholder(name, { exact: true }).filter({ visible: true }).fill(value)
  await press('核算运费与总额')
  const submit = item('提交订单')
  await expect(submit).toBeDisabled()
  const summary = await body()
  for (const amount of ['6.00', '8.00', '10.00', '24.00', '168.40', '192.40']) assert.ok(summary.includes('¥' + amount))
  await inspect(page)
  // 两项同意书不可相互替代，单独选择任一条均不能提交，且撤回其中一项要立即失效。
  await press('我已了解中性')
  await expect(submit).toBeDisabled()
  await press('我已阅读药品')
  await expect(submit).toBeEnabled()
  await press('我已了解中性')
  await expect(submit).toBeDisabled()
  await press('我已了解中性')
  await expect(submit).toBeEnabled()
}

/** 用独立运营会话核对实收与服务端分组快照，预期值均以整数分计，包含三件商品和三份运费。 */
async function verifyOrder(api) {
  const summary = await api.admin('getSummary')
  assert.deepEqual([summary.orderCount, summary.pendingShipment, summary.paidCents], [1, 1, 19240])
  const orders = (await api.admin('listAdminOrders')).list
  assert.equal(orders.length, 1)
  const order = await api.admin('getAdminOrder', { id: orders[0].id })
  assert.ok(order.canShip && order.deliveryAddress)
  assert.deepEqual([order.subtotalCents, order.freightCents, order.totalCents], [16840, 2400, 19240])
  assert.equal(order.groups.length, 3)
  const fees = Object.fromEntries(order.groups.map(group => [group.department, group.freightCents]))
  assert.deepEqual(fees, { DAILY: 600, PRIVATE: 800, OTC: 1000 })
  return order
}

/** 对同一次下单可选注入已提交但响应断开的故障，只有显式重试且原请求标识一致才能继续。 */
export async function checkout(api, ui, network, loseReply = false) {
  const { page, tab, press, see, section } = ui
  await tab('我的')
  await press('本地模拟登录')
  await see('退出登录')
  await tab('首页')
  await section('私密专区')
  await press('确认已满')
  await addProduct(ui, network, '温感按摩器', true)
  await section('非处方药')
  await addProduct(ui, network, '维生素片')
  await addProduct(ui, network, '云柔洁面巾')
  await tab('购物车')
  await see('去结算')
  await inspect(page)
  await press('去结算')
  await quote(ui)
  assert.equal(network.count('createQuote'), 1)
  assert.equal(network.count('createOrder'), 0)
  const verifyRetry = loseReply && disconnectAfterCommit(network, 'createOrder')
  await press('提交订单')
  if (verifyRetry) {
    await see('重试原提交')
    await expect(ui.item('我已阅读药品')).toBeDisabled()
    await inspect(page)
    // 浏览器时间前移覆盖 800 毫秒的防抖间隔，用户主动恢复前不得自动重放。
    await page.clock.fastForward(850)
    assert.equal(network.count('createOrder'), 1)
    await press('重试原提交')
  }
  await see('模拟支付')
  if (verifyRetry) verifyRetry()
  assert.equal(network.count('createOrder'), loseReply ? 2 : 1)
  await press('模拟支付')
  await press('模拟成功')
  await see('已支付')
  assert.equal(network.count('simulatePayment'), 1)
  await inspectStorage(page)
  return verifyOrder(api)
}
