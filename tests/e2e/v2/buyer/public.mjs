/** 正式 H5 仅允许固定门店匿名浏览。网络层对每个实际请求做白名单校验，本层核查可见文案和去向。 */
import assert from 'node:assert/strict'
import { inspect, inspectStorage } from '../support/ui.mjs'
import { buyer } from './checkout.mjs'

/** 不只检查入口是否隐藏，也确认口令、交易和受限摘要没有挂载到当前可见树。 */
async function anonymous(ui) {
  const text = await ui.body()
  assert.ok(!/温感按摩器|轻巧款|柔韧亲密环|确认已满|已确认成年|本地模拟|微信登录/.test(text))
  const buttons = await ui.page.locator('button:visible, [role="button"]:visible').allTextContents()
  assert.ok(!buttons.some(label => /立即购买|加入购物车|支付|提交订单|登录|切换门店|确认收货/.test(label)))
  assert.equal(await ui.page.locator('input[type=password], textarea').count(), 0)
  await inspectStorage(ui.page)
}

/** 通过新文档直达，确保路由没有继承前一页的商城缓存。仅返回操作名和状态码供断言。 */
async function visit(ui, network, origin, route, expected) {
  await ui.page.goto('about:blank')
  const baseline = network.publicResponses.length
  await ui.page.goto(origin + '/#/' + route, { waitUntil: 'domcontentloaded' })
  await ui.see(expected)
  await anonymous(ui)
  const responses = network.publicResponses.slice(baseline)
  assert.ok(responses.some(([name, status]) => name === 'getShop' && status === 200))
  return responses.filter(([name]) => name !== 'getShop')
}

/** 正式构建使用示例 HTTPS 来源。只有独立测试客户获取受限商品引用，不向公开页面传入年龄声明。 */
export async function publicBrowse({ open, api }) {
  const restricted = await api.product('PRIVATE')
  const ordinary = await api.product('DAILY')
  await open('public', async (page, network, origin) => {
    const ui = buyer(page)
    await page.setViewportSize({ width: 320, height: 738 })
    await ui.see('云柔洁面巾')
    await anonymous(ui)
    await inspect(page)
    await ui.tab('分类')
    // 首页与分类都有同名输入框，切页时上一页尚可见。只允许在已完成第一轮产品读取的分类页输入。
    const catalog = page.locator('.shop-page:visible').filter({ has: page.locator('.catalog-tabs:visible') })
    await catalog.getByText('云柔洁面巾', { exact: true }).filter({ visible: true }).first().waitFor()
    const search = catalog.getByPlaceholder('搜索商品名称').filter({ visible: true })
    await search.fill('按摩器')
    await catalog.getByText('没有找到商品', { exact: true }).waitFor()
    await anonymous(ui)
    await search.fill('云柔')
    await ui.press('云柔洁面巾', catalog)
    await ui.see('规格与价格')
    await anonymous(ui)
    await inspect(page)
    await ui.press('回首页')
    await ui.tab('购物车')
    await ui.see('请在微信小程序中使用购物车。')
    await anonymous(ui)
    await ui.tab('我的')
    const redirect = '请在微信小程序中管理个人资料和订单。'
    await ui.see(redirect)
    await anonymous(ui)

    const product = 'browse/product/index?'
    const hidden = '本页暂时无法展示该商品。请回首页查看其他商品，或前往微信小程序。'
    // 无效与未授权引用得到同样的不可见状态；两个冲突的引用必须在发商品请求之前被拒绝。
    for (const query of ['id=' + restricted.id, 'scene=' + restricted.id, 'id=' + '0'.repeat(32)]) {
      const reads = await visit(ui, network, origin, product + query, hidden)
      assert.deepEqual(reads, [['getProduct', 404]])
    }
    const conflict = 'scene=' + restricted.id + '&id=' + ordinary.id
    assert.deepEqual(await visit(ui, network, origin, product + conflict, hidden), [])
    const code = 'scene=' + ordinary.id + '&shop=songyu'
    assert.deepEqual(await visit(ui, network, origin, product + code, '规格与价格'), [['getProduct', 200]])
    await ui.see(ordinary.title)
    for (const route of ['orders/list/index', 'trade/addresses/index', 'trade/checkout/index', 'orders/detail/index?id=unavailable']) {
      assert.deepEqual(await visit(ui, network, origin, route, redirect), [])
    }
    assert.equal(network.calls.length, network.publicResponses.length)
    assert.equal(network.publicResponses.filter(([, status]) => status === 404).length, 3)
  })
}
