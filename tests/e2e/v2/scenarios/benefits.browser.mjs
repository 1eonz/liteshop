/** 从 tests/e2e/v2 执行 pnpm test benefits。仅使用隔离店、虚构地址和本机模拟支付。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { buyer } from '../buyer/checkout.mjs'
import { inspect, inspectStorage } from '../support/ui.mjs'

export const title = '自愿入会、领取日用品券、重新报价和核销后利润'

/** 默认不加入会员。主动开启面板后才查询，入会和领取是两次相互独立的授权。 */
async function claimCoupon(ui, network) {
  await ui.tab('我的')
  await ui.press('本地模拟登录')
  await ui.see('退出登录')
  assert.equal(network.count('updateMembership'), 0)
  await ui.press('会员与优惠券')
  await ui.press('自愿加入本店会员')
  await ui.see('本店积分 0')
  // 提交动作间隔为一秒。推进浏览器时钟，不改变服务端活动有效期。
  await ui.page.clock.fastForward(1100)
  await ui.press('领取优惠券')
  await ui.see('已领取')
  await expect(ui.item('领取优惠券')).toHaveCount(0)
  assert.equal(network.count('updateMembership'), 2)
}

/** 3 件各 16.90 元，另收 6 元运费。领取不等于使用，买家主动改选后须作废第一次报价。 */
async function applyCoupon(ui, network) {
  await ui.tab('首页')
  await ui.press('云柔洁面巾')
  await ui.press('选择规格')
  for (let i = 0; i < 2; i++) await ui.press('+', ui.dialog())
  await ui.press('立即购买', ui.dialog())
  const fields = [
    ['填写收货人姓名', '手填测试'], ['11 位手机号码', '13000000000'], ['省、直辖市或自治区', '浙江省'],
    ['填写城市', '杭州市'], ['填写区县', '西湖区'], ['街道、门牌号及房间号', '测试路 01 号'],
  ]
  for (const [name, value] of fields) await ui.page.getByPlaceholder(name, { exact: true }).fill(value)
  await ui.press('核算运费与总额')
  await ui.see('应付 ¥56.70')
  await ui.press('选择本店优惠')
  await ui.press('使用并重新核算')
  await ui.see('核算运费与总额')
  await expect(ui.item('提交订单')).toHaveCount(0)
  assert.equal(network.count('createOrder'), 0)
  await ui.page.clock.fastForward(1100)
  await ui.press('核算运费与总额')
  await ui.see('应付 ¥55.69')
  assert.equal(network.count('createQuote'), 2)
  await inspect(ui.page)
}

/** 以另一运营会话查询核销和利润。取服务端支付时刻所属东八区日期，避免午夜跨日时误查前一日。 */
async function checkRedemption(api) {
  const campaigns = await api.admin('listCampaigns')
  const [coupon] = campaigns.list
  assert.deepEqual([coupon.claimed, coupon.reserved, coupon.used], [1, 0, 1])
  const orders = await api.admin('listAdminOrders')
  assert.equal(orders.total, 1)
  const order = await api.admin('getAdminOrder', { id: orders.list[0].id })
  const [line] = order.groups[0].items
  assert.deepEqual([line.discountCents, order.subtotalCents, order.freightCents, order.totalCents], [101, 4969, 600, 5569])
  const { voucher } = await api.admin('getOrderCare', { id: order.id })
  assert.equal(voucher.paidCents, 5569)
  const day = new Date(Date.parse(voucher.paidAt) + 8 * 3600000).toISOString().slice(0, 10)
  const query = { day, orderId: order.id }
  const before = await api.admin('getProfitReport', { query })
  assert.equal(before.profitCents, null)
  await api.admin('updateOrderCosts', {
    id: order.id, body: {
      revision: before.list[0].revision, skuId: line.skuId, unitCents: 800, shippingCents: 400, reason: '本机合成运单',
    },
  })
  const after = await api.admin('getProfitReport', { query })
  assert.deepEqual([after.pending, after.paidCents, after.costCents, after.profitCents], [0, 5569, 2400, 2769])
}

/** 活动只有一个可领名额。交易通过完整买家界面发起，查询运营报表不复用买家身份。 */
export async function run({ api, open }) {
  const now = Date.now()
  await api.admin('createCampaign', { body: {
    name: '本机日用品券', kind: 'FIXED', thresholdCents: 1000, value: 101, limit: 1,
    startsAt: new Date(now - 3600000).toISOString(), endsAt: new Date(now + 86400000).toISOString(),
  } })
  await open('buyer', async (page, network) => {
    await page.clock.install()
    const ui = buyer(page)
    await claimCoupon(ui, network)
    await applyCoupon(ui, network)
    await ui.press('提交订单')
    await ui.press('模拟支付')
    await ui.press('模拟成功')
    await ui.see('已支付')
    assert.equal(network.count('createOrder'), 1)
    await inspectStorage(page)
  })
  await checkRedemption(api)
}
