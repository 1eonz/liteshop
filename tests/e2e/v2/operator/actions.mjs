/** 运营台公共操作。用实际登录、对话框和发货表单验证跨端订单，不在浏览器内注入会话。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { inspect, inspectStorage, screen } from '../support/ui.mjs'

/** 选择本轮门店的临时口令。凭证只经过表单提交，关闭上下文后不复用。 */
export async function login(api, page, shop = 'qihe') {
  const ui = screen(page)
  await ui.see('运营账号登录')
  await ui.tab(shop === 'qihe' ? '栖和' : '松屿')
  await page.locator('input[name=username]').fill('operator')
  await page.locator('input[name=password]').fill(api.passwords[shop])
  await ui.click('登录运营台')
  await page.getByRole('link', { name: '工作台', exact: true }).waitFor()
  await inspectStorage(page, true)
  return ui
}

/** 退出后清除门店数据及登录态，后续使用另一账号必须重新登录。 */
export async function logout(ui) {
  await ui.click('退出')
  await ui.see('运营账号登录')
  await inspectStorage(ui.page, true)
}

/** 以买家端看到的订单号核对工作台。每个履约组录入单独运单，先退回确认再真正提交一次。 */
export async function ship(ui, network, orderNumber, departments) {
  const { page, click, see, dialog } = ui
  await see('查看订单')
  assert.ok((await page.locator('main').innerText()).includes(orderNumber))
  await click('查看订单')
  await see('发货登记')
  await see('收货资料')
  for (const [index, department] of departments.entries()) {
    await page.locator('input[name=' + department + '-carrier]').fill('顺丰速运')
    await page.locator('input[name=' + department + '-tracking]').fill('SFFAKE' + (index + 1))
  }
  await click('确认发货')
  await see('核实出库信息')
  await inspect(page)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  assert.equal(network.count('shipOrder'), 0)
  await expect(dialog().locator('input[name=DAILY-tracking]')).toHaveValue('SFFAKE1')
  await click('确认发货')
  await click('确认出库')
  await expect(dialog()).not.toContainText('收货资料')
  assert.equal(network.count('shipOrder'), 1)
}
