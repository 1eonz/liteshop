/** 在独立测试店录入采购单并分仓。只用本机虚构档案，原始库存和新批次分开核对。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { login } from '../operator/actions.mjs'
import { fillDialog } from '../operator/staff.mjs'
import { inspect, inspectStorage } from '../support/ui.mjs'

export const title = '本店采购取消确认、实收、调拨与批次双仓守恒'

/** 只创建本次核对需要的一个供应商和一个备货仓，列表回显后才能进入采购。 */
async function prepareSupply(ui) {
  await ui.nav('库存流水')
  await ui.click('采购与分仓')
  for (const [tab, action, name] of [
    ['供应商', '新增供应商', '测试进货商'],
    ['仓库', '新增备货仓', '测试备货仓'],
  ]) {
    await ui.click(tab, ui.dialog())
    await ui.click(action, ui.dialog())
    await fillDialog(ui, { name })
    await ui.click('确认保存', ui.dialog())
    await ui.see(name + ' · 启用')
  }
  await ui.click('采购单', ui.dialog())
  await ui.click('创建采购单', ui.dialog())
  await ui.click('60 抽', ui.dialog())
  await fillDialog(ui, { quantity: '8', unitCents: '800' })
  await ui.click('确认保存', ui.dialog())
  await ui.see('待入库')
}

/** 首次退出实收对话框不写入。重新打开后录入有效期超过临期界限的同一批次。 */
async function receiveSupply(ui, network) {
  await ui.click('采购实收', ui.dialog())
  await ui.click('取消', ui.dialog())
  assert.equal(network.count('updatePurchase'), 0)
  await ui.click('采购实收', ui.dialog())
  const expiresOn = new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10)
  await fillDialog(ui, { lotNo: 'LOCAL-SUPPLY', expiresOn })
  await ui.click('确认保存', ui.dialog())
  await ui.see('已入库')
  await ui.click('查看分仓', ui.dialog())
  await ui.see('8 / 0')
  assert.equal(network.count('createPurchase'), 1)
  assert.equal(network.count('updatePurchase'), 1)
}

/** 原仓余额为 8 件，备货仓没有实物。移动后原批号和总实物数都必须保持。 */
export async function run({ api, open }) {
  await open('operator', async (page, network) => {
    const ui = await login(api, page)
    await prepareSupply(ui)
    await receiveSupply(ui, network)
    const main = ui.dialog().getByRole('row').filter({ hasText: '8 / 0' })
    await ui.click('调拨', main)
    await fillDialog(ui, { quantity: '3', reason: '本机分仓核对' })
    await ui.click('确认保存', ui.dialog())
    await ui.see('5 / 0')
    await ui.see('3 / 0')
    await ui.see('本机分仓核对')
    assert.equal(network.count('createStockMove'), 1)
    await inspect(page)
    await inspectStorage(page, true)
  })
  const purchases = await api.admin('listPurchases')
  assert.equal(purchases.total, 1)
  const [purchase] = purchases.list
  assert.deepEqual([purchase.status, purchase.quantity, purchase.unitCents, purchase.lotNo],
    ['RECEIVED', 8, 800, 'LOCAL-SUPPLY'])
  const { balances, list } = await api.admin('listStockMoves', { query: { batchId: purchase.batchId } })
  assert.equal(balances.find(row => row.warehouseId === 'MAIN').physical, 5)
  assert.equal(balances.reduce((total, row) => total + row.physical, 0), 8)
  assert.deepEqual(list.map(row => row.action).sort(), ['RECEIVE', 'TRANSFER'])
}
