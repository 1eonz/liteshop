/** 用本机 H5 和隔离 API 验证购物车并发控制。只丢弃已写入的回执，恢复时必须读到真实新件数。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { buyer } from '../buyer/checkout.mjs'
import { duringRequest, inspect, inspectStorage } from '../support/ui.mjs'

export const title = '购物车连点只改量一次，丢失回执后只读复核再进入一次结算'

/** 由买家实际选规格加购。初始一件，后续两次加量都在演示商品限购范围内。 */
async function prepareCart(ui) {
  await ui.tab('我的')
  await ui.press('本地模拟登录')
  await ui.see('退出登录')
  await ui.tab('首页')
  await ui.press('云柔洁面巾')
  await ui.press('加入购物车')
  await ui.press('加入购物车', ui.dialog())
  await ui.see('已加入购物车')
  await ui.press('回首页')
  await ui.see('精选商品')
  await ui.tab('购物车')
  await ui.see('去结算')
}

/** 数量、移除、选择和结算都依赖同一份清单，不允许在写入或核对期间使用旧数据。 */
async function expectCartLocked(ui) {
  for (const label of ['增加数量', '减少数量', '移除', '取消全选', '去结算']) {
    await expect(ui.button(label)).toBeDisabled()
  }
}

/** 普通双击先验证成功路径，再让服务端确认第三件。购物车没有重提步骤，不能用要求二次写入的断线助手。 */
async function loseCartReply(ui, network) {
  const increase = ui.button('增加数量')
  const quantity = ui.page.locator('.cart-entry:visible .quantity-input__value')
  await expect(quantity).toHaveText('1')
  const writes = network.count('setCartItem')
  await duringRequest(network, 'setCartItem', () => increase.dblclick(), async () => {
    await ui.see('正在更新购物车…')
    await expectCartLocked(ui)
    await expect(quantity).toHaveText('1')
  })
  await expect(quantity).toHaveText('2')
  await expect(increase).toBeEnabled()
  assert.equal(network.count('setCartItem'), writes + 1)

  const reads = network.count('getCart')
  let committed = false
  network.intercept = async (name, route, url) => {
    if (name !== 'setCartItem') return false
    const response = await route.fetch({ url, maxRedirects: 0, maxRetries: 0 })
    assert.equal(response.status(), 200)
    const result = await response.json()
    assert.equal(result.code, 0)
    assert.deepEqual(result.data.items.map(line => line.quantity), [3])
    committed = true
    await route.abort('connectionreset')
    return true
  }
  try {
    await increase.click()
    await expect(ui.page.locator('.shop-notice:visible')).toContainText('请重新加载购物车，核对最新件数后再结算。')
  } finally {
    network.intercept = undefined
  }
  assert.equal(committed, true)
  // 跨过改量的 500 毫秒冷却期，证明继续锁定是因为写入结果未知，只有成功读回才可解除。
  await ui.page.clock.fastForward(550)
  await expect(quantity).toHaveText('2')
  await expectCartLocked(ui)
  await inspect(ui.page)
  assert.equal(network.count('getCart'), reads)
  assert.equal(network.count('setCartItem'), writes + 2)
}

/** 复核期间继续锁定结算。以请求清单和页面金额共同确认，连点恢复只发一次读取且未再写入。 */
async function reviewCart(ui, network) {
  const retry = ui.button('重新加载')
  const before = network.calls.length
  await duringRequest(network, 'getCart', () => retry.dblclick(), async () => {
    await expect(retry).toBeDisabled()
    await expect(retry).toHaveAttribute('aria-busy', 'true')
    await expectCartLocked(ui)
  })
  await expect(ui.page.locator('.cart-entry:visible .quantity-input__value')).toHaveText('3')
  await expect(ui.page.locator('.shop-bar:visible')).toContainText('¥50.70')
  await expect(retry).toHaveCount(0)
  await expect(ui.button('去结算')).toBeEnabled()
  // 门店公示可能独立刷新，核对购物车操作时排除该定时读取。
  assert.deepEqual(network.calls.slice(before).filter(name => name !== 'getShop'), ['getCart'])
}

/** 真实双击并检查历史栈。一次返回应直接回到三件商品的购物车，不应再停在另一个结算页。 */
export async function run({ open }) {
  await open('buyer', async (page, network) => {
    await page.clock.install()
    const ui = buyer(page)
    await prepareCart(ui)
    await loseCartReply(ui, network)
    await reviewCart(ui, network)
    const depth = await page.evaluate(() => history.length)
    await ui.button('去结算').dblclick()
    await ui.see('核算运费与总额')
    assert.equal(await page.evaluate(() => history.length), depth + 1)
    await page.goBack()
    await expect(ui.button('去结算')).toBeEnabled()
    await expect(page.locator('.cart-entry:visible .quantity-input__value')).toHaveText('3')
    // 仅检查按钮可用无法发现同步锁没有释放，返回后还要由用户主动进入一次并确认新页面内容。
    await ui.click('去结算')
    await ui.see('核算运费与总额')
    assert.equal(network.count('setCartItem'), 3)
    assert.equal(network.count('deleteCartItem'), 0)
    assert.equal(network.count('createOrder'), 0)
    await inspectStorage(page)
  })
}
