/** 运营台履约操作供真实买家下单流程调用。调整待付金额、仓库实收、客服查看和财务退款各用独立岗位。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { inspect } from '../support/ui.mjs'

/** 新增浙江实重覆盖。四件各 100 克，前 250 克 6 元，余 150 克按两段各 1.50 元计费。 */
export async function configureFreight(ui, network) {
  await ui.nav('运费规则')
  const { page } = ui
  const daily = page.locator('main section').filter({ has: page.getByRole('heading', { name: '日用好物' }) })
  await ui.click('新增省级规则', daily)
  const rule = daily.locator('.section').last()
  await expect(ui.button('保存运费规则')).toBeDisabled()
  await rule.locator('select').selectOption('WEIGHT')
  await rule.getByRole('checkbox', { name: '浙江' }).check()
  const fields = { '首段（克）': '250', '首段费（分）': '600', '续段（克）': '100', '续段费（分）': '150' }
  for (const [label, value] of Object.entries(fields)) await rule.getByLabel(label).fill(value)

  // 同类目的第二条覆盖不可再勾浙江。删除尚未填写的覆盖后，必须重新确认整套规则。
  await ui.click('新增省级规则', daily)
  await expect(rule.getByRole('checkbox', { name: '浙江' })).toBeDisabled()
  await ui.click('移除规则', rule)
  await expect(ui.button('保存运费规则')).toBeDisabled()
  await page.locator('main input[type=checkbox][required]').check()
  await ui.click('保存运费规则')
  await ui.see('运费规则已保存。')
  assert.equal(network.count('updateFreight'), 1)
  await inspect(page)
}

/** 调价只改订单行，不改变确认过的配送费用。先取消确认，确保原单未被改写。 */
export async function reducePrice(ui, network, order) {
  await ui.nav('订单与履约')
  await ui.click('查看订单')
  const dialog = ui.dialog()
  await expect(dialog).toContainText(order.orderNo)
  await ui.click('变更订单')
  await ui.page.keyboard.press('Escape')
  assert.equal(network.count('changeOrder'), 0)
  await ui.click('变更订单')
  await dialog.locator('select').first().selectOption('PRICE')
  await dialog.locator('select').last().selectOption(order.groups[0].items[0].skuId)
  await dialog.locator('input[name=priceCents]').fill('1099')
  await dialog.locator('textarea').fill('本机核算每件 10.99 元')
  await dialog.locator('input[type=checkbox]').check()
  await expect(dialog).toContainText('52.96')
  await inspect(ui.page)
  await ui.click('确认保存')
  await ui.see('已登记变更，请复核原单。')
  assert.equal(network.count('changeOrder'), 1)
}

/** 工单尚未验收时客服能看到待核实状态，不能以回复代替实收和退款。 */
export async function checkSupport(ui) {
  await ui.nav('服务与退款')
  await ui.click('查看工单')
  await ui.see('待仓配验收')
  await expect(ui.button('整单原路退款')).toHaveCount(0)
  await expect(ui.button('登记实收')).toHaveCount(0)
  await inspect(ui.page)
}

/** 核对两个原批次，数量大于一件的批次再拆出一件开封品。实收四件，合格复入三件。 */
export async function inspectLots(ui, network) {
  await ui.nav('订单与履约')
  await ui.click('查看订单')
  await ui.click('登记实收')
  const dialog = ui.dialog()
  const areas = dialog.locator('section')
  await expect(areas).toHaveCount(2)
  await expect(ui.button('变更订单')).toHaveCount(0)
  await ui.click('拆分同批')
  await expect(dialog.locator('section .form-grid')).toHaveCount(3)
  for (const area of await areas.all()) {
    const rows = area.locator('.form-grid')
    await rows.first().locator('select').selectOption('SEALED')
    await rows.first().locator('input[type=checkbox]').check()
    if (await rows.count() === 2) await rows.last().locator('select').selectOption('OPENED')
  }
  await dialog.locator('input[name=evidence]').fill('LOCAL-QC')
  await dialog.locator('input[type=checkbox]').last().check()
  await inspect(ui.page)
  await ui.click('确认登记实收')
  await ui.see('合格复入 3')
  await ui.see('隔离 1')
  assert.equal(network.count('inspectReturn'), 1)
}

/** 财务确认时退款金额应沿用减价后原单。回到工单后不能自动退款，也不能拒绝已验收的货物。 */
export async function settleRefund(ui, network) {
  await ui.nav('服务与退款')
  await ui.click('查看工单')
  await ui.see('隔离 1')
  await expect(ui.button('拒绝申请')).toHaveCount(0)
  await ui.dialog().locator('textarea').fill('已核对原单与实收')
  await ui.click('整单原路退款')
  await expect(ui.dialog()).toContainText('52.96')
  await ui.page.keyboard.press('Escape')
  assert.equal(network.count('replyTicket'), 0)
  await ui.click('整单原路退款')
  await ui.click('确认整单退款')
  await ui.see('已退款')
  await expect.poll(() => network.count('listTickets')).toBeGreaterThan(1)
  assert.equal(network.count('replyTicket'), 1)
  await inspect(ui.page)
  await ui.click('关闭', ui.dialog())
}

/** 经规格和订单筛选逐行核对，打开原单仍保留已签收事实。筛选字段不得进入地址栏。 */
export async function traceInventory(ui, order) {
  const { page } = ui
  const sku = order.groups[0].items[0].skuId
  await ui.nav('库存流水')
  await page.locator('input[name=orderId]').fill(order.id)
  await page.locator('input[name=skuId]').fill(sku)
  await ui.click('查询流水')
  await expect(page.locator('main tbody tr')).toHaveCount(9)
  for (const label of ['退回实收', '复入', '隔离', '出库', '占用']) await ui.see(label)
  assert.ok(!page.url().includes(order.id) && !page.url().includes(sku))
  await ui.click(order.id)
  await expect(ui.dialog()).toContainText('已完成')
  await expect(ui.dialog()).toContainText('已退款')
  await expect(ui.dialog()).not.toContainText('收货资料')
}
