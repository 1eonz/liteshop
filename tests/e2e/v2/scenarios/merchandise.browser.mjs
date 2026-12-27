/** 对同一件演示非处方药逐步核实建品、归档、收货、复核与低库存，公开目录用未登录请求独立校对。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { fillDialog, staffSessions } from '../operator/staff.mjs'
import { disconnectAfterCommit, inspect } from '../support/ui.mjs'

export const title = '分类改名、建品重试、编辑归档、仓配入库与非处方药异人复核'

/** 先创建再修改同店展示分组，编辑时不能借修改名称改变监管类目。 */
async function maintainGroup(ui, network, group) {
  await ui.click('管理分类')
  await ui.click('新建分类')
  await ui.dialog().locator('select[name=department]').selectOption('OTC')
  await fillDialog(ui, { name: '资料核对中' })
  await ui.click('确认保存')
  await ui.see('资料核对中')
  await ui.click('编辑分类', ui.dialog().locator('tr').filter({ hasText: '资料核对中' }))
  await expect(ui.dialog().locator('select[name=department]')).toBeDisabled()
  await fillDialog(ui, { name: group, position: '3' })
  await ui.click('确认保存')
  await ui.see(group)
  await ui.page.keyboard.press('Escape')
  assert.equal(network.count('createCategory'), 1)
  assert.equal(network.count('updateCategory'), 1)
}

/** 首次写入后断开浏览器回执，原内容再次点击必须取到同一商品，不允许产生第二份草稿。 */
async function createDraft(ui, network, group, name, row) {
  await ui.click('新建商品')
  const dialog = ui.dialog()
  await dialog.locator('select').first().selectOption('OTC')
  await dialog.locator('select[name=categoryId]').selectOption({ label: group })
  await fillDialog(ui, {
    title: name, subtitle: '本机演示', description: '合成资料，无实际商品', imageKey: 'vitamin',
    manufacturer: '示例制造商', instructions: '仅供离线核实，不可使用', approvalNo: 'DEMO-ONLY',
    warning: '禁止销售', maxPerOrder: '2', returnPolicy: '仅作演示，退回实物全部隔离',
  })
  // 价格以分、重量以克、阈值以件录入。首个规格的标识由服务端在首次保存时生成。
  for (const [key, value] of Object.entries({ label: '演示包装', price: '3300', grams: '100', threshold: '5' })) {
    await dialog.locator('[name$="-' + key + '"]').fill(value)
  }
  const verifyRetry = disconnectAfterCommit(network, 'createProduct')
  await ui.click('保存草稿')
  await expect(dialog).toContainText('原内容重试会沿用本次请求标识')
  assert.equal(network.count('createProduct'), 1)
  await ui.click('保存草稿')
  await expect(row).toContainText('需其他人复核上架')
  verifyRetry()
  await expect(ui.button('上架', row)).toHaveCount(0)
}

/** 通过原规格改价，再归档并恢复。日常列表和归档列表必须互斥，恢复不能顺带上架。 */
async function amendDraft(ui, network, row) {
  await ui.click('编辑商品', row)
  const dialog = ui.dialog()
  await expect(dialog.locator('select').first()).toBeDisabled()
  await dialog.locator('[name$="-price"]').fill('3390')
  await ui.click('增加规格')
  await ui.click('移除规格', dialog.locator('section .section').last())
  await ui.click('保存草稿')
  await expect(row).toContainText('33.90')
  assert.equal(network.count('updateProductDraft'), 1)
  await ui.click('归档', row)
  await ui.page.keyboard.press('Escape')
  assert.equal(network.count('archiveProduct'), 0)
  await ui.click('归档', row)
  await ui.click('归档', dialog)
  await expect(row).toHaveCount(0)
  const archive = ui.page.getByRole('checkbox', { name: '查看归档' })
  await archive.check()
  await expect(row).toContainText('已归档')
  await ui.click('恢复', row)
  await ui.click('恢复', dialog)
  await expect(row).toHaveCount(0)
  await archive.uncheck()
  await expect(row).toContainText('已下架')
  await expect(ui.button('上架', row)).toHaveCount(0)
  assert.equal(network.count('archiveProduct'), 2)
}

/** 仓配只登记四件实物。有效期相对本轮时间计算，不使固定样例在未来变成临期批次。 */
async function receiveSample(ui, network, row) {
  await ui.click('查看批次', row)
  await ui.click('登记入库', ui.dialog())
  const expiresOn = new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10)
  await fillDialog(ui, { lotNo: 'TEST-01', expiresOn, quantity: '4' })
  await ui.click('登记入库', ui.dialog())
  await ui.see('已登记新批次，请核对最新数量。')
  assert.equal(network.count('addBatch'), 1)
}

/** 复核员第一次退出不改变发布状态，重新核对修订后的价格、批准信息与素材后只发布一次。 */
async function approveSample(ui, network, row) {
  const { page, dialog } = ui
  await expect(ui.button('新建商品')).toHaveCount(0)
  await ui.click('上架', row)
  for (const value of ['DEMO-ONLY', 'vitamin', '33.90']) await expect(dialog()).toContainText(value)
  await inspect(page)
  await page.keyboard.press('Escape')
  assert.equal(network.count('updateProduct'), 0)
  await ui.click('上架', row)
  await page.setViewportSize({ width: 360, height: 840 })
  await inspect(page)
  await dialog().getByRole('checkbox').check()
  await ui.click('确认上架', dialog())
  await expect(row).toContainText('已上架')
  assert.equal(network.count('updateProduct'), 1)
  await page.getByRole('checkbox', { name: '仅低库存' }).check()
  await expect(page.locator('main tbody tr')).toHaveCount(1)
  await expect(row).toContainText('可购买')
}

/** 用分类、原商品号与规格号逐层核实。库存入账不能代替上架，第二店仍没有这件商品。 */
export async function run(context) {
  const { api } = context
  const enter = await staffSessions(context, ['WAREHOUSE', 'REVIEWER'])
  const name = '零售复核样品（演示）'
  const group = '本店样品分类'
  const query = { department: 'OTC', q: name }
  const lookup = () => api.request('listProducts', { query })
  const row = ui => ui.page.locator('main tbody tr').filter({ hasText: name })
  await enter('OWNER', async (ui, network) => {
    await ui.nav('商品与批次')
    await maintainGroup(ui, network, group)
    await createDraft(ui, network, group, name, row(ui))
    const initial = await api.admin('listAdminProducts', { query })
    assert.equal(initial.total, 1)
    await amendDraft(ui, network, row(ui))
    const amended = (await api.admin('listAdminProducts', { query })).list[0]
    assert.equal(amended.id, initial.list[0].id)
    assert.equal(amended.skus.length, 1)
    assert.equal(amended.skus[0].id, initial.list[0].skus[0].id)
  })
  assert.equal((await lookup()).total, 0)
  await enter('WAREHOUSE', (ui, network) => receiveSample(ui, network, row(ui)))
  assert.equal((await lookup()).total, 0)
  await enter('REVIEWER', (ui, network) => approveSample(ui, network, row(ui)))
  const visible = await lookup()
  assert.equal(visible.total, 1)
  const warning = await api.admin('listAdminProducts', { query: { lowStock: true } })
  assert.equal(warning.total, 1)
  assert.equal(warning.list[0].id, visible.list[0].id)
  assert.equal(warning.list[0].skus[0].availableStock, 4)
  assert.equal(visible.list[0].priceCents, 3390)
  assert.equal((await api.request('listProducts', { query, headers: { 'X-Shop-Code': 'songyu' } })).total, 0)
}
