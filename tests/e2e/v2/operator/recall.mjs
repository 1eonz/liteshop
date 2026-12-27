/** 从订单商品关联实际预占批次。召回后只保留追溯入口，运营台与 API 均不得再执行发货。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { inspect } from '../support/ui.mjs'
import { login, logout } from './actions.mjs'

/** 按当前订单实际绑定的商品和规格查货。批次顺序和批号都由本轮测试库决定。 */
async function batches(api, item) {
  const { list } = await api.admin('listAdminProducts')
  const product = list.find(p => p.id === item.productId)
  return product.skus.find(s => s.id === item.skuId).batches
}

/** 经商品工作区提交一次召回，在受影响清单打开原订单核对停发状态，随后按原路退出。 */
async function stopShipment(api, page, network, order, lotNo) {
  const ui = await login(api, page)
  const { click, nav, see, dialog, button } = ui
  await nav('商品与批次')
  await click('查看批次', page.getByRole('row').filter({ hasText: '维生素片' }))
  await see('规格与批次')
  await click('召回', dialog().getByRole('row').filter({ hasText: lotNo }))
  await see('召回批次')
  await dialog().locator('textarea').fill('本机审核召回')
  await click('核对批次与原因')
  await click('返回', dialog())
  await expect(dialog().locator('textarea')).toHaveValue('本机审核召回')
  assert.equal(network.count('recallBatch'), 0)
  await click('核对批次与原因')
  await expect(button('返回', dialog())).toBeFocused()
  await inspect(page)
  await click('确认召回')
  await see('批次已召回')
  await see('受影响订单')
  await click(order.id, dialog())
  await expect(dialog()).toContainText('原分配批次不可用')
  await expect(dialog()).not.toContainText('收货资料')
  await expect(button('确认发货', dialog())).toHaveCount(0)
  assert.ok(!page.url().includes(order.id))
  await page.setViewportSize({ width: 330, height: 795 })
  await inspect(page)
  await page.keyboard.press('Escape')
  await click('完成核对')
  await see('规格与批次')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  assert.equal(network.count('recallBatch'), 1)
  assert.equal(network.count('shipOrder'), 0)
  await logout(ui)
}

/** 召回不能自行退钱或释放预占。返回的复核函数在退款完成后再查原批次，防止误扣实物。 */
export async function recallLot(api, open, order) {
  const item = order.groups.find(group => group.department === 'OTC').items[0]
  const locked = (await batches(api, item)).filter(lot => lot.locked > 0)
  assert.equal(locked.length, 1)
  const [lot] = locked
  assert.equal(lot.locked, 1)
  await open('operator', (page, network) => stopShipment(api, page, network, order, lot.lotNo))
  const held = await api.admin('getAdminOrder', { id: order.id })
  assert.ok(!held.canShip && !held.deliveryAddress && held.holdReason)
  assert.equal(held.paymentStatus, 'SUCCESS')
  const shipments = order.groups.map(({ department }, index) => ({
    department, carrier: '顺丰速运', trackingNo: 'SFLOCAL' + (index + 1),
  }))
  await api.admin('shipOrder', { id: order.id, body: { shipments }, status: 409 })
  /** 核对召回保留、在库不减和预占状态。只比较状态，不输出批号与货品资料。 */
  async function checkStock(count) {
    const current = (await batches(api, item)).find(record => record.id === lot.id)
    assert.deepEqual([current.recalled, current.physical, current.locked], [true, lot.physical, count])
  }
  await checkStock(1)
  return () => checkStock(0)
}
