/** 由本机 H5 买家真实加购物品，在同一购物车内切换屏幕尺寸，验证勾选和结算栏的可达性。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { buyer } from '../buyer/checkout.mjs'
import { inspect } from '../support/ui.mjs'

export const title = '购物车左侧勾选联动合计，小屏滚动和变宽后结算栏仍紧贴导航'

/** 使用隔离门店的四款日用品默认规格，各加一件。压缩视口高度即可形成长列表，无须改写响应。 */
async function fillDailyCart(ui) {
  await ui.tab('我的')
  await ui.press('本地模拟登录')
  await ui.see('退出登录')
  await ui.tab('首页')
  for (const name of ['云柔洁面巾', '青柚净手液', '蒸汽眼罩', '随行收纳包']) {
    await ui.press(name)
    await ui.press('加入购物车')
    await ui.press('加入购物车', ui.dialog())
    await ui.see('已加入购物车')
    await ui.press('回首页')
    await ui.see('精选商品')
  }
  await ui.tab('购物车')
  await ui.see('去结算')
  await expect(ui.page.locator('.cart-entry:visible')).toHaveCount(4)
}

/** 逐行状态、全选读屏语义与底部合计必须同步更新。四个价格取自本机种子，避免用页面自身算期望值。 */
async function expectSelection(ui, state, count, price) {
  const checked = ui.page.locator('.cart-entry:visible .cart-choice[aria-pressed="true"]')
  await expect(checked).toHaveCount(count)
  await expect(ui.button(state === 'true' ? '取消全选' : '全选')).toHaveAttribute('aria-pressed', state)
  await expect(ui.page.locator('.cart-total:visible .shop-price')).toHaveText(price)
  await expect(ui.page.locator('.cart-total__hint:visible')).toContainText('已选 ' + count + ' 件')
  await expect(ui.button('去结算')).toBeEnabled({ enabled: count > 0 })
}

/** 触屏取消单件，键盘从半选恢复全选，再清空选择。确认重新单选只计算该商品的价格。 */
async function toggleDailyGoods(ui) {
  const towel = ui.button(/^选择云柔洁面巾/)
  await expectSelection(ui, 'true', 4, '¥94.60')
  await towel.tap()
  await expect(towel).toHaveAttribute('aria-pressed', 'false')
  await expectSelection(ui, 'mixed', 3, '¥77.70')
  await ui.button('全选').press('Space')
  await expectSelection(ui, 'true', 4, '¥94.60')
  await ui.button('取消全选').tap()
  await expectSelection(ui, 'false', 0, '¥0.00')
  await towel.tap()
  await expect(towel).toHaveAttribute('aria-pressed', 'true')
  await expectSelection(ui, 'mixed', 1, '¥16.90')
  await ui.button('全选').tap()
  await expectSelection(ui, 'true', 4, '¥94.60')
}

/** 量按钮本身的点击区域。所有商品行都要把选择放在图片左侧，且两者垂直居中。 */
async function expectLeftChoices(rows) {
  const entries = await rows.evaluateAll(nodes => nodes.map(row => ({
    choice: row.querySelector('.cart-choice').getBoundingClientRect().toJSON(),
    art: row.querySelector('.cart-entry__art').getBoundingClientRect().toJSON(),
  })))
  assert.equal(entries.length, 4)
  for (const { choice, art } of entries) {
    assert.ok(choice.width >= 44 && choice.height >= 44)
    assert.ok(choice.left >= 0 && choice.right <= art.left)
    assert.ok(Math.abs(choice.top + choice.height / 2 - art.top - art.height / 2) <= 1)
  }
}

/** 等窗口变化和 ResizeObserver 的测量回写完成，再比较实际边界。最多容许一个 CSS 像素的取整差。 */
async function expectDock(page) {
  // Taro 返回首页后可能暂时保留商品详情栏。限定购物车根节点，不能靠出现顺序猜测当前操作栏。
  const bar = page.locator('.shop-page--cart .shop-bar:visible')
  const nav = page.locator('.taro-tabbar__tabbar-bottom:visible')
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const [checkout, tabs] = await Promise.all([bar.boundingBox(), nav.boundingBox()])
  assert.ok(checkout && tabs && checkout.height > 0 && tabs.height > 0)
  assert.ok(Math.abs(tabs.y + tabs.height - page.viewportSize().height) <= 1)
  assert.ok(Math.abs(checkout.y + checkout.height - tabs.y) <= 1)
  await expect(page.locator('.cart-submit:visible')).toBeInViewport({ ratio: 1 })
  return checkout.y
}

/** 直接滚动承载购物车的 Taro 页面，避免点击最后一件时 Playwright 自动滚动掩盖底部留白不足。 */
async function scrollDailyCart(page, rows, width) {
  await page.setViewportSize({ width, height: 480 })
  const scroller = page.locator('.taro_page:visible').filter({ has: rows })
  await scroller.evaluate(node => { node.scrollTop = 0 })
  const initialTop = await expectDock(page)
  await expectLeftChoices(rows)
  const limit = await scroller.evaluate(node => node.scrollHeight - node.clientHeight)
  assert.ok(limit > 0)
  for (const offset of [Math.round(limit / 2), limit]) {
    await scroller.evaluate((node, top) => { node.scrollTop = top }, offset)
    await expect.poll(() => scroller.evaluate(node => node.scrollTop)).toBe(offset)
    assert.equal(await expectDock(page), initialTop)
  }
  const last = await rows.last().boundingBox()
  assert.ok(last && last.y >= 0 && last.y + last.height <= initialTop)
  await expect(rows.last().locator('.quantity-input')).toBeInViewport({ ratio: 1 })
  await inspect(page)
}

/** 同一页面由短列表切到长列表，再恢复大屏。勾选和滚动仅影响本地界面，不能触发写入或报价。 */
export async function run({ open }) {
  await open('buyer', async (page, network) => {
    const ui = buyer(page)
    await fillDailyCart(ui)
    const rows = page.locator('.cart-entry:visible')
    await expectDock(page)
    await toggleDailyGoods(ui)
    for (const width of [320, 390]) await scrollDailyCart(page, rows, width)
    await page.setViewportSize({ width: 390, height: 844 })
    await expectDock(page)
    await expectSelection(ui, 'true', 4, '¥94.60')
    assert.equal(network.count('setCartItem'), 4)
    assert.equal(network.count('deleteCartItem'), 0)
    assert.equal(network.count('createQuote'), 0)
  })
}
