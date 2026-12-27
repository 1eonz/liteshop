/** 本机商城可切店。检索无结果、空分组和访问条件分别核对，不允许恢复动作跨到其他店或受限类目。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { buyer } from '../buyer/checkout.mjs'
import { inspect, inspectStorage } from '../support/ui.mjs'

export const title = '首页与分组空态逐层恢复，撤回专区及换店后清空原店身份'

/** 在第一店建两个日用品分组，仅其中一组放合成商品。另一店没有这些分组，切换后不能沿用。 */
async function prepareGroups(api) {
  const category = await api.admin('createCategory', { body: { name: '旅行装', department: 'DAILY', position: 1 } })
  await api.admin('createCategory', { body: { name: '随身护理', department: 'DAILY', position: 2 } })
  const product = await api.admin('createProduct', { body: {
    department: 'DAILY', categoryId: category.id, title: '轻柔洁面巾', subtitle: '旅行装', imageKey: 'towel',
    description: '本机陈列样品', manufacturer: '', approvalNo: '', instructions: '', warning: '',
    returnPolicy: '密封完好后另核实', maxPerOrder: 2,
    skus: [{ label: '测试一件', priceCents: 1590, weightGrams: 100, lowStockThreshold: 5 }],
  } })
  await api.admin('updateProduct', { id: product.id, body: { revision: product.revision, published: true } })
  const expiresOn = new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10)
  await api.admin('addBatch', { id: product.skus[0].id, body: { lotNo: 'STORE-01', expiresOn, quantity: 10 } })
}

/** 点击插画下方的引导按钮，只撤销检索词。示例关键词不应进入 URL 和持久化存储。 */
async function clearSearch(ui, network, restored) {
  const { page } = ui
  const query = page.getByPlaceholder('搜索商品名称', { exact: true }).filter({ visible: true })
  const marker = 'sample-empty-query'
  await query.fill(marker)
  await ui.see('没有找到商品')
  await expect(page.locator('.shop-empty__image:visible')).toHaveCount(1)
  await inspect(page)
  const before = network.count('listProducts')
  await ui.press('清空搜索', page.locator('.shop-empty:visible'))
  await expect(query).toHaveValue('')
  // 首页精选标题可能早于商品响应出现，须同时等到真实查询和相应内容再核对次数。
  await expect.poll(() => network.count('listProducts')).toBe(before + 1)
  await ui.see(restored)
  if (restored === '精选商品') await ui.see('云柔洁面巾')
  await page.waitForLoadState('networkidle')
  assert.equal(network.count('listProducts'), before + 1)
  assert.ok(!page.url().includes(marker))
  const saved = await page.evaluate(value =>
    JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]).includes(value), marker)
  assert.equal(saved, false)
}

/** 空分组先清词，仍然没有内容时才返回本类全部分组。已选的非空分组也需保留。 */
async function exerciseFilters(ui, network) {
  await ui.see('云柔洁面巾')
  await clearSearch(ui, network, '精选商品')
  await ui.section('日常护理')
  // 商品副标题也包含“旅行装”，只选分组按钮，避免误进商品详情。
  const filters = ui.page.locator('.catalog-filters:visible')
  await ui.press('旅行装', filters)
  await ui.see('轻柔洁面巾')
  await clearSearch(ui, network, '轻柔洁面巾')
  assert.ok(!(await ui.body()).includes('云柔洁面巾'))
  await ui.press('随身护理', filters)
  await ui.see('这个分组暂时没有商品')
  await ui.page.setViewportSize({ width: 320, height: 740 })
  await clearSearch(ui, network, '这个分组暂时没有商品')
  await ui.press('查看全部分组')
  await ui.see('云柔洁面巾')
  assert.ok(!/温感按摩器|维生素片/.test(await ui.body()))
  await inspect(ui.page)
  await ui.press('私密专区')
  await ui.see('访问条件')
  await expect(ui.page.locator('.shop-empty:visible')).toHaveCount(0)
  await ui.press('确认已满')
  await ui.see('温感按摩器')
  await ui.press('退出专区')
  await expect(ui.text('温感按摩器')).toHaveCount(0)
  assert.equal(network.count('confirmAge'), 1)
}

/** 未登录时由买家主动进入，先验证空车入口。取消切换保留会话，确认后第二店不应出现原店分组。 */
async function switchShop(ui, network) {
  await ui.tab('我的')
  await ui.press('本地模拟登录')
  await ui.see('退出登录')
  await ui.tab('购物车')
  await ui.see('购物车还是空的')
  await ui.press('继续浏览')
  await ui.see('精选商品')
  await ui.tab('我的')
  await ui.press('切换门店')
  await ui.see('确认切换')
  await ui.press('取消')
  await ui.see('退出登录')
  assert.equal(network.count('logout'), 0)
  await ui.press('切换门店')
  await ui.press('确认切换')
  await ui.see('松屿')
  await ui.tab('我的')
  await ui.see('本地模拟登录')
  await expect.poll(() => network.count('logout')).toBe(1)
  await ui.tab('首页')
  await ui.section('日常护理')
  await ui.see('云柔洁面巾')
  assert.ok(!/轻柔洁面巾|旅行装|随身护理|温感按摩器/.test(await ui.body()))
  await inspectStorage(ui.page)
}

/** 同一页面栈验证两店，避免新开浏览器掩盖原有授权和筛选残留。 */
export async function run({ api, open }) {
  await prepareGroups(api)
  await open('buyer', async (page, network) => {
    const ui = buyer(page)
    await exerciseFilters(ui, network)
    await switchShop(ui, network)
  })
}
