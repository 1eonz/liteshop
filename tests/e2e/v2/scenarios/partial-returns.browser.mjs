/** 从 tests/e2e/v2 运行 pnpm test partial-returns。全流程只使用隔离店、虚构地址和模拟收退款。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { buyer } from '../buyer/checkout.mjs'
import { ship } from '../operator/actions.mjs'
import { staffSessions } from '../operator/staff.mjs'
import { inspect, inspectStorage } from '../support/ui.mjs'

export const title = '同规格两次按件退回、跨批验收与最后一笔退运费'

/** 直购四件日用品跨两个出库批次，合计 4 × 1690 分加组内 600 分运费。收件资料不保存到地址簿。 */
async function orderFour(api, ui) {
  await ui.tab('我的')
  await ui.press('本地模拟登录')
  await ui.see('退出登录')
  await ui.tab('首页')
  await ui.press('云柔洁面巾')
  await ui.press('选择规格')
  for (let count = 1; count < 4; count++) await ui.press('+', ui.dialog())
  await ui.press('立即购买', ui.dialog())
  const address = [
    ['填写收货人姓名', '手填测试'], ['11 位手机号码', '13000000000'], ['省、直辖市或自治区', '浙江省'],
    ['填写城市', '杭州市'], ['填写区县', '西湖区'], ['街道、门牌号及房间号', '测试路 01 号'],
  ]
  for (const [hint, value] of address) await ui.page.getByPlaceholder(hint, { exact: true }).fill(value)
  await ui.press('核算运费与总额')
  await ui.see('应付 ¥73.60')
  await ui.press('提交订单')
  await ui.press('模拟支付')
  await ui.press('模拟成功')
  await ui.see('已支付')
  const orders = await api.admin('listAdminOrders')
  assert.equal(orders.total, 1)
  return orders.list[0]
}

/** 买家按剩余件数选择原规格，确认范围之前不能提交。下一次申请不得沿用旧的同意和数量。 */
async function requestTwo(ui, remaining) {
  await ui.press('申请按件退回')
  await ui.press('可退 ' + remaining + ' 件')
  await ui.press('+', ui.page.locator('.quantity-input:visible'))
  await ui.page.locator('textarea:visible').fill('本次仅退两件')
  await expect(ui.item('确认申请按件退回')).toBeDisabled()
  await ui.press('我确认仅退回')
  await ui.press('确认申请按件退回')
  await ui.see('仓库尚未验收，请先联系门店确认交接安排。')
  await inspect(ui.page)
}

/** 初次选两批各一件，第二次只能选剩余批次的两件。每笔登记后单独核对已退件数与未处理的资金。 */
async function receiveTwo(ui, network, first) {
  await ui.nav('订单与履约')
  await ui.click('查看订单')
  await ui.click('登记实收')
  const dialog = ui.dialog()
  await expect(ui.button('确认登记实收')).toBeDisabled()
  const available = dialog.locator('section').filter({ has: ui.page.getByRole('button', { name: '选择此批' }) })
  await expect(available).toHaveCount(first ? 2 : 1)
  // 选中后按钮会改名，下一轮仍从待选批次首行操作，不能沿用已经失效的下标。
  await ui.click('选择此批', available.first())
  if (first) await ui.click('选择此批', available.first())
  else await dialog.locator('input[type=number]').fill('2')
  for (const row of await dialog.locator('.form-grid').all()) {
    await row.locator('select').selectOption('SEALED')
    await row.locator('input[type=checkbox]').check()
  }
  await dialog.locator('input[name=evidence]').fill(first ? 'LOCAL-ONE' : 'LOCAL-TWO')
  await dialog.locator('input[type=checkbox]').last().check()
  await ui.click('确认登记实收')
  await expect(ui.page.locator('dialog[open]')).toHaveCount(1)
  await expect(ui.dialog()).toContainText('实收凭证')
  assert.equal(network.count('inspectReturn'), 1)
}

/** 仅处理当前开放的工单。取消确认不会发起退款，重开时金额仍对应本次申请。 */
async function settleTwo(ui, network, amount) {
  await ui.nav('服务与退款')
  await ui.page.locator('main select').first().selectOption('OPEN')
  await ui.page.waitForLoadState('networkidle')
  await ui.click('查看工单')
  await ui.dialog().locator('textarea').fill('已核对两件实收和组内运费')
  await ui.click('按件原路退款')
  await expect(ui.dialog()).toContainText(amount)
  await ui.page.keyboard.press('Escape')
  assert.equal(network.count('replyTicket'), 0)
  await ui.click('按件原路退款')
  await ui.click('确认按件退款')
  await ui.see('本次退款已核实，无需再次发起。')
  assert.equal(network.count('replyTicket'), 1)
}

/** 每次用独立会话查询原单、批次及已核实工单。实收只消耗退回余量，退款后才增加累计额。 */
async function balance(api, id, units, cents) {
  const order = await api.admin('getAdminOrder', { id })
  assert.equal(order.groups[0].items[0].returnableQuantity, units)
  assert.equal(order.dispatchLots.reduce((sum, lot) => sum + lot.returnableQuantity, 0), units)
  assert.equal(order.refundedCents, cents)
  assert.equal(order.paymentStatus, cents === 7360 ? 'REFUNDED' : 'SUCCESS')
  const settled = order.tickets.filter(ticket => ticket.refundVerified)
  assert.equal(settled.reduce((sum, ticket) => sum + ticket.refundCents, 0), cents)
}

/** 同一买家连续申请，仓配、财务每次均重新登录。校验两个独立退款结果和原单累计值。 */
export async function run(context) {
  const { api, open } = context
  const enter = await staffSessions(context, ['WAREHOUSE', 'FINANCE'])
  await open('buyer', async (page, network) => {
    const ui = buyer(page)
    const order = await orderFour(api, ui)
    await enter('WAREHOUSE', async (staff, traffic) => {
      await staff.nav('订单与履约')
      await ship(staff, traffic, order.orderNo, ['DAILY'])
    })
    await ui.press('刷新')
    await ui.see('待收货')
    for (const first of [true, false]) {
      const amount = first ? '33.80' : '39.80'
      await requestTwo(ui, first ? 4 : 2)
      await enter('WAREHOUSE', (staff, traffic) => receiveTwo(staff, traffic, first))
      await balance(api, order.id, first ? 2 : 0, first ? 0 : 3380)
      await enter('FINANCE', (staff, traffic) => settleTwo(staff, traffic, amount))
      await ui.press('查询处理进度')
      await ui.see('本次已退 ¥' + amount)
      await ui.see(first ? '累计已退 ¥33.80' : '退款金额 ¥73.60')
      await balance(api, order.id, first ? 2 : 0, first ? 3380 : 7360)
    }
    await expect(page.getByText('本次退款已核实', { exact: true }).filter({ visible: true })).toHaveCount(2)
    await expect(ui.item('申请按件退回')).toHaveCount(0)
    assert.equal(network.count('createTicket'), 2)
    await inspectStorage(page)
  })
}
