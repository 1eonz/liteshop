/** 核对同一笔原单的工作台报表和资金日账。金额按已核实收款、已核实退款及不含运费的成交小计分别检查。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

/** 收款、退款各记其核实当天，允许跨日。原单只买四件，付款后排行为 43.96 元，确认全退后不再上榜。 */
export async function checkReport(ui, network, refunded) {
  const { page } = ui
  const days = page.getByRole('table', { name: '近七日收退款' }).locator('tbody tr')
  const ranking = page.getByRole('table', { name: '商品销量前十' })
  await expect(days).toHaveCount(7)
  assert.equal(network.count('getSalesReport'), 1)
  // 无交易日期保留零值，不能把全退视作从未收到过款，也不能用订单日替代两个独立金额。
  const paid = await days.locator('td:nth-child(3)').allTextContents()
  const returned = await days.locator('td:nth-child(4)').allTextContents()
  const untouched = Array(7).fill('¥0.00')
  const recorded = ['¥52.96', ...Array(6).fill('¥0.00')].sort()
  assert.deepEqual(paid.sort(), recorded)
  assert.deepEqual(returned.sort(), refunded ? recorded : untouched)
  if (refunded) {
    await ui.see('暂无计入排行的商品')
    await expect(ranking).toHaveCount(0)
  } else {
    await expect(ranking.locator('tbody td')).toHaveText(['1 · 云柔洁面巾', '4', '¥43.96'])
  }
}

/** 对账日以北京时间为准。跨午夜时用两天各自的完整本店流水，避免错把另一日的款项当作差异。 */
export async function reconcileMoney(api, ui, network, orderId, start) {
  const businessDay = time => new Date(time + 8 * 3600000).toISOString().slice(0, 10)
  const days = new Set([businessDay(start), businessDay(Date.now())])
  const directions = []
  let activeDays = 0
  await ui.nav('资金对账')
  await ui.see('本店资金流水')
  for (const day of days) {
    const query = { day }
    const before = await api.admin('listFunds', { query })
    if (!before.total) continue
    activeDays++
    await ui.page.locator('main input[type=date]').fill(day)
    await expect(ui.page.locator('main tbody tr')).toHaveCount(before.total)
    for (const entry of before.list) {
      assert.equal(entry.orderId, orderId)
      assert.equal(entry.amountCents, 5296)
      directions.push(entry.kind)
    }
    const csv = before.list.map(row => [row.kind, row.reference, row.channelId, 5296].join(',')).join('\n')
    await ui.click('导入标准行')
    await ui.dialog().locator('textarea').fill(csv)
    await ui.dialog().getByRole('checkbox').check()
    await ui.click('确认整日核对')
    await ui.see('核对时未发现差异。')
    await ui.see('匹配笔数 ' + before.total)
    // 仅退款标准行改少一分。能定位到渠道差异，同时原单与本店入账不应被改动。
    if (before.list.some(row => row.kind === 'REFUND')) {
      await ui.click('导入标准行')
      await ui.dialog().locator('textarea').fill(csv.replace(/^(REFUND,.*,)5296$/m, (_, row) => row + '5295'))
      await ui.dialog().getByRole('checkbox').check()
      await ui.click('确认整日核对')
      await ui.see('金额不符')
      await ui.see('差异笔数 1')
      await ui.click('刷新')
      const current = await api.admin('getStatement', { query })
      const { reason, localCents, channelCents } = current.differences[0]
      assert.deepEqual([reason, localCents, channelCents], ['AMOUNT', 5296, 5295])
    }
    assert.deepEqual(await api.admin('listFunds', { query }), before)
  }
  assert.deepEqual(directions.sort(), ['CHARGE', 'REFUND'])
  assert.equal(network.count('compareStatement'), activeDays + 1)
}
