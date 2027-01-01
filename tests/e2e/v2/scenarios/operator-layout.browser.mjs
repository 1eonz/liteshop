/** 用同一隔离门店分别打开桌面和手机商家入口，检查商品表格、编辑窗口和订单状态筛选的实际操作。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { login, logout } from '../operator/actions.mjs'
import { inspect } from '../support/ui.mjs'

export const title = '桌面商品列表与表单保持紧凑，手机可操作末列，两端订单状态按各自方式切换'

/** 测量实际点击区域，单位为 CSS 像素。桌面约束单行高度，手机同时保证横向和纵向触达范围。 */
async function expectOperatorControls(controls, mobile) {
  await expect(controls.first()).toBeVisible()
  const sizes = await controls.evaluateAll(nodes => nodes.map(node => {
    const { width, height } = node.getBoundingClientRect()
    return { width, height }
  }))
  for (const { width, height } of sizes) {
    if (mobile) assert.ok(width >= 44 && height >= 44)
    else assert.ok(width > 0 && height > 0 && height <= 38)
  }
}

/** 九件商品中至少八行完整出现在桌面首屏，允许系统字体带来一行差异。只计算完整行，排除下方露头的行。 */
async function expectDesktopCatalog(rows) {
  await expect.poll(() => rows.evaluateAll(nodes => nodes.filter(node => {
    const { top, bottom, height } = node.getBoundingClientRect()
    return height > 0 && top >= 0 && bottom <= window.innerHeight
  }).length)).toBeGreaterThanOrEqual(8)
  await expect(rows.nth(7).getByRole('button', { name: '查看批次' })).toBeInViewport({ ratio: 1 })
}

/** 打开空白草稿后测量限购、价格、重量和预警数量，退出应恢复原按钮焦点且不写入草稿。 */
async function checkProductWindow(ui, network, mobile) {
  const trigger = ui.button('新建商品')
  await expectOperatorControls(trigger, mobile)
  await trigger.click()
  const dialog = ui.page.getByRole('dialog', { name: '新建商品' })
  const numbers = dialog.getByRole('spinbutton')
  await expect(numbers).toHaveCount(4)
  await expectOperatorControls(numbers, mobile)
  // 等本机选图分块就绪，用中文名称操作，检查用户看到的标签没有替换保存时需要的原始编号。
  const sample = ui.button('洁面巾', dialog)
  await sample.click()
  await expect(sample).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.locator('input[name=imageKey]')).toHaveValue('towel')
  const close = ui.button('关闭', dialog)
  await expectOperatorControls(close, mobile)
  await inspect(ui.page)
  if (mobile) await close.click()
  else await ui.page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  assert.equal(network.count('createProduct'), 0)
}

/** 先确认末列整组操作已经露出，再实际查看首行批次。先点击再检查可能被浏览器自动滚动掩盖遮挡。 */
async function checkMobileColumns(ui, row) {
  const jump = ui.button('查看操作')
  await expectOperatorControls(jump, true)
  await jump.click()
  await ui.see('返回首列')
  const actions = row.locator('td:last-child button')
  await expectOperatorControls(actions, true)
  for (const action of await actions.all()) await expect(action).toBeInViewport({ ratio: 1 })
  const title = await row.locator('td:first-child strong').innerText()
  await ui.click('查看批次', row)
  await expect(ui.dialog()).toContainText(title)
  await ui.click('关闭', ui.dialog())
  await ui.click('返回首列')
  await ui.see('查看操作')
  await expect(row.locator('td:first-child strong')).toBeInViewport({ ratio: 1 })
}

/** 通过真实请求的状态参数和地址栏联合核对。空订单列表只验证文字不能证明切换传给了服务端。 */
async function checkOrderFilters(ui, network, mobile) {
  const { page } = ui
  await ui.nav('订单与履约')
  await ui.see('暂无符合条件的订单')
  const select = page.getByRole('combobox', { name: '订单状态' })
  const radios = page.getByRole('radio')
  const requested = []
  // 只观察当前页面的状态枚举，实际响应仍来自本次隔离服务。
  network.intercept = (name, route, url) => {
    if (name === 'listAdminOrders') requested.push(new URL(url).searchParams.get('status'))
    return false
  }
  try {
    if (mobile) {
      await expect(radios).toHaveCount(0)
      await expectOperatorControls(select, true)
      await select.selectOption('PAID')
      await expect(select).toHaveValue('PAID')
    } else {
      await expect(select).toHaveCount(0)
      await expectOperatorControls(page.getByRole('group', { name: '订单状态' }).locator('label'), false)
      // 单选本体仅供读屏，鼠标点击可见文字。方向键必须沿用此时的焦点，无需再次定位控件。
      await ui.tab('待付款')
      await expect(page.getByRole('radio', { name: '待付款' })).toBeChecked()
      await expect.poll(() => requested.at(-1)).toBe('PENDING_PAYMENT')
      await ui.see('清除筛选')
      await page.keyboard.press('ArrowRight')
      await expect(page.getByRole('radio', { name: '已付款' })).toBeChecked()
    }
    await expect(page).toHaveURL(/\/orders\?status=PAID$/)
    await expect.poll(() => requested.at(-1)).toBe('PAID')
    await ui.see('清除筛选')
    await inspect(page)
  } finally {
    network.intercept = undefined
  }
}

/** 每个入口使用独立会话。手机端重新载入带入口标识的文档，避免仅缩窄桌面窗口误测桌面导航。 */
export async function run({ api, open }) {
  for (const mobile of [false, true]) {
    await open('operator', async (page, network, origin) => {
      if (mobile) {
        await page.setViewportSize({ width: 320, height: 768 })
        await page.goto('about:blank')
        await page.goto(origin + '/#/mobile/products')
      } else {
        await page.setViewportSize({ width: 1344, height: 832 })
      }
      const ui = await login(api, page)
      if (!mobile) await ui.nav('商品与批次')
      const rows = page.locator('main tbody tr')
      await ui.see('云柔洁面巾')
      const filters = page.getByRole('search')
      await expectOperatorControls(filters.getByRole('searchbox'), mobile)
      await expectOperatorControls(filters.getByRole('combobox'), mobile)
      await expectOperatorControls(filters.getByRole('button'), mobile)
      // 复选框使用整行标签扩大点击范围，不能把小方框的图形尺寸误当作触控尺寸。
      await expectOperatorControls(filters.locator('label').filter({ has: page.getByRole('checkbox') }), mobile)
      if (!mobile) await expectDesktopCatalog(rows)
      await checkProductWindow(ui, network, mobile)
      if (mobile) await checkMobileColumns(ui, rows.first())
      await checkOrderFilters(ui, network, mobile)
      if (mobile) await ui.click('更多')
      await logout(ui)
    })
  }
}
