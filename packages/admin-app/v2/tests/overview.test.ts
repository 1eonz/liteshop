/** 工作台和商品选图使用契约原始字段。测试不需要会话，不向门店发送请求。 */
import test from 'node:test'
import assert from 'node:assert/strict'
import type { OrderSummary } from '@liteshop/shared-types'
import { waitingOrders } from '../src/pages/overview/queues.ts'
import { summarizeReport } from '../src/pages/overview/report.ts'
import { acceptedArtwork, artworkChoices } from '../src/pages/products/artwork.ts'
import { sampleArtworkNames } from '../src/pages/products/artworkNames.ts'

/** 最近一页全在退款时仍可能有更早待办。预览最多展示四条，保持原分页顺序。 */
test('工作台区分无待办与空预览，不把退款中订单列入待办', () => {
  const orders = Array.from({ length: 20 }, (_, index): OrderSummary => ({
    id: String(index), orderNo: String(index), status: 'PAID', paymentStatus: 'REFUNDING',
    totalCents: 99, itemCount: 1, createdAt: '', expiresAt: '',
  }))
  assert.deepEqual(waitingOrders([], 0), { rows: [], more: false })
  assert.deepEqual(waitingOrders(orders, 21), { rows: [], more: true })
  const confirmed = orders.slice(2).map(row => ({ ...row, paymentStatus: 'SUCCESS' as const }))
  const result = waitingOrders([...orders.slice(0, 2), ...confirmed], 20)
  assert.deepEqual(result.rows.map(row => row.id), ['2', '3', '4', '5'])
})

/** 各记账日可以先退款后收款，不能把净额用作柱状图上限。 */
test('收退款分别求和，共用单日峰值，空店不会除零', () => {
  const first = { day: '2026-10-01', orderCount: 0, paidCents: 0, refundCents: 0 }
  const empty = { paid: 0, refunded: 0, peak: 0, orders: 0 }
  assert.deepEqual(summarizeReport([]), empty)
  assert.deepEqual(summarizeReport([first]), empty)
  assert.deepEqual(summarizeReport([
    { ...first, refundCents: 2400 },
    { day: '2026-10-02', orderCount: 3, paidCents: 1299, refundCents: 128 },
  ]), { paid: 1299, refunded: 2528, peak: 2400, orders: 3 })
})

/** 只为两家样例门店显示本机清单，正式门店的核准范围由接口复核。 */
test('选图按类目限制，正式构建无演示选项，素材键不能带路径或协议', () => {
  const choices = artworkChoices(true, 'qihe', 'DAILY')
  assert.equal(acceptedArtwork('towel', choices), true)
  assert.equal(acceptedArtwork('vitamin', choices), false)
  assert.equal(acceptedArtwork('vitamin', artworkChoices(true, 'songyu', 'OTC')), true)
  assert.equal(artworkChoices(true, 'other', 'DAILY'), undefined)
  assert.equal(artworkChoices(false, 'qihe', 'PRIVATE'), undefined)
  assert.equal(acceptedArtwork('item-2026'), true)
  for (const key of ['', 'https://example.com/a', '../towel', 'A', 'a'.repeat(65), 'a\n']) {
    assert.equal(acceptedArtwork(key), false)
  }
})

/** 文件名只作图片引用。三类示例图均须有易辨识的中文名称，名称本身不可替代提交编号。 */
test('商品选图以中文区分同类图片，提交仍保留原编号', () => {
  for (const department of ['DAILY', 'PRIVATE', 'OTC'] as const) {
    const keys = artworkChoices(true, 'qihe', department)
    assert.ok(keys)
    const labels = keys.map(key => sampleArtworkNames[key])
    assert.equal(new Set(labels).size, keys.length)
    for (const label of labels) {
      assert.match(label, /\p{Script=Han}/u)
      assert.equal(acceptedArtwork(label, keys), false)
    }
  }
  assert.equal(sampleArtworkNames.towel, '洁面巾')
  assert.equal(sampleArtworkNames.bottle, '净手液')
})
