/** 从 tests/e2e/v2 运行 pnpm test order-care。使用本机买家与隔离运营台，短信、订阅和支付只由离线替身处理。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { buyer, checkout } from '../buyer/checkout.mjs'
import { login, ship } from '../operator/actions.mjs'
import { inspect, inspectStorage } from '../support/ui.mjs'

export const title = '双渠道授权与撤销、原单销售凭证、药学登记及召回跟进'

/** 首次拒绝不改授权。每次只修改一个渠道，另一项必须保留上一次已确认的选择。 */
async function enableChannels(ui, network) {
  await ui.press('回首页')
  await ui.tab('我的')
  await ui.press('服务通知')
  await ui.see('订阅消息已关闭 · 短信已关闭')
  await ui.press('暂不订阅')
  assert.equal(network.count('updateNotifications'), 0)
  await ui.press('服务通知')
  await ui.press('开启订阅消息')
  await ui.see('订阅消息已开启 · 短信已关闭')
  await ui.press('开启短信通知')
  await ui.see('订阅消息已开启 · 短信已开启')
  assert.equal(network.count('updateNotifications'), 2)
}

/** 在出库与召回之间主动撤销。核实之前的模拟尝试不会改写为撤销后的状态。 */
async function disableChannels(ui, network) {
  await ui.press('刷新')
  await ui.see('发货提醒')
  await ui.see('订阅消息 · 已模拟　短信 · 已模拟')
  await ui.press('撤销订阅消息')
  await ui.see('订阅消息已关闭 · 短信已开启')
  await ui.press('撤销短信通知')
  await ui.see('订阅消息已关闭 · 短信已关闭')
  assert.equal(network.count('updateNotifications'), 4)
  await inspect(ui.page)
}

/** 按实际出库流水定位药品批次。用后台表单登记药学服务和跟进，随后从独立会话核对关联事件。 */
async function recordCare({ api, open }, order) {
  const drug = order.groups.find(group => group.department === 'OTC').items[0]
  const movements = await api.admin('listInventory', { query: { orderId: order.id } })
  const lot = movements.list.find(row => row.kind === 'SHIP' && row.skuId === drug.skuId)
  assert.ok(lot)
  await open('operator', async (page, network) => {
    const staff = await login(api, page)
    await staff.nav('订单与履约')
    await staff.click('查看订单')
    await staff.click('销售凭证与服务')
    await staff.click('登记药学服务')
    await staff.dialog().locator('textarea').fill('本机核对药品说明')
    await staff.click('确认登记')
    await staff.see('已登记，请核对最新记录和渠道状态。')
    await api.admin('recallBatch', { id: lot.batchId, body: { reason: '隔离批次核查' } })
    await staff.click('刷新', staff.dialog())
    await staff.click('登记召回跟进')
    await staff.dialog().locator('select').selectOption('CONTACTED')
    await staff.dialog().locator('textarea').fill('本机核对退回安排')
    await staff.click('确认登记')
    await expect(staff.dialog()).toContainText('已联系')
    assert.equal(network.count('recordOrderCare'), 2)
    await inspect(page)
    await inspectStorage(page, true)
  })
  const care = await api.admin('getOrderCare', { id: order.id })
  const notices = care.notices.filter(notice => notice.kind === 'RECALL')
  assert.equal(notices.length, 1)
  const [recall] = notices
  assert.ok(recall.batchId === lot.batchId && recall.subscriptionState === 'DISABLED' && recall.smsState === 'DISABLED')
  assert.ok(care.records.some(record => record.kind === 'PHARMACY'))
  assert.ok(care.records.some(record => record.noticeId === recall.id && record.outcome === 'CONTACTED'))
  assert.ok(care.voucher.lines.some(line => line.lots.includes(lot.lotNo)))
  return lot.lotNo
}

/** 撤销渠道后站内仍有中性召回记录。只有主动进入原单查看凭证才展示批次。 */
export async function run(context) {
  const { api, open } = context
  await open('buyer', async (page, network) => {
    const ui = buyer(page)
    const order = await checkout(api, ui, network)
    await enableChannels(ui, network)
    await open('operator', async (desktop, requests) => {
      const staff = await login(api, desktop)
      await ship(staff, requests, order.orderNo, ['DAILY', 'PRIVATE', 'OTC'])
    })
    await disableChannels(ui, network)
    const batch = await recordCare(context, order)
    await ui.press('刷新')
    await ui.see('召回提醒')
    const inbox = await ui.body()
    assert.ok(!inbox.includes(batch) && !inbox.includes('本机核对退回安排'))
    const item = page.locator('.shop-section:visible').filter({ has: ui.text('召回提醒') }).last()
    await expect(item).toContainText('已关闭')
    await ui.press('查看原单', item)
    await ui.see('待收货')
    await ui.press('查看销售凭证')
    await ui.see('原单实付 ¥192.40')
    await ui.see('出库批号 · ' + batch)
    await ui.press('收起销售凭证')
    assert.equal(network.count('getVoucher'), 1)
    await inspectStorage(page)
  })
}
