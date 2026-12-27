/** 仅验证真实微信包的页面与事件，涵盖隐藏页、迟到请求、商品码隐私和门店自然到期。 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bounded } from '../support/sandbox.mjs'
import { runMini, until } from './runtime.mjs'

/** 在门店返回前执行另一次动作，先确认请求已送出。释放后继续等原请求结束。 */
async function holdShop(mini, start, inspect) {
  const gate = { entered: Promise.withResolvers(), release: Promise.withResolvers() }
  mini.state.gate = gate
  try {
    await start()
    await bounded(gate.entered.promise)
    await inspect()
  } finally {
    gate.release.resolve()
  }
  await mini.idle()
}

/** 触发一轮下拉，必须由页面自己停止系统下拉动画，不允许下拉触发交易写入。 */
async function pull(mini) {
  await mini.idle()
  const { state, current } = mini
  const previous = state.stops
  const before = state.calls.length
  current().onPullDownRefresh()
  await until(() => state.stops > previous)
  await mini.idle()
  assert.equal(state.stops, previous + 1)
  return state.calls.slice(before)
}

/** 四个 tab 先核门店，只有可见页读取自己的内容。登录后购物车合并并发手势，切走须停刷。 */
export async function refresh({ api, build }) {
  await runMini(api, build.mini, async mini => {
    for (const route of mini.config.pages) {
      const config = JSON.parse(readFileSync(join(build.mini, route + '.json'), 'utf8'))
      assert.equal(config.enablePullDownRefresh, true)
      await mini.visit(route)
      await mini.see('本地模拟')
      const calls = await pull(mini)
      const catalog = /^pages\/(home|catalog)\//.test(route)
      assert.deepEqual(calls, catalog ? ['getShop', 'listProducts'] : ['getShop'])
    }
    const { state } = mini
    state.offline = true
    assert.deepEqual(await pull(mini), ['getShop'])
    state.offline = false
    assert.deepEqual(await pull(mini), ['getShop'])
    await mini.tap('本地模拟登录')
    await mini.see('退出登录')
    const cart = await mini.visit('pages/cart/index')
    await mini.see('本地模拟')
    await mini.idle()
    let start = state.calls.length
    const gesture = () => cart.onPullDownRefresh()
    await holdShop(mini, gesture, async () => {
      gesture()
      assert.deepEqual(state.calls.slice(start), ['getShop'])
    })
    assert.deepEqual(state.calls.slice(start), ['getShop', 'getCart'])
    const prior = state.stops
    start = state.calls.length
    await holdShop(mini, gesture, async () => {
      cart.onHide()
      await until(() => state.stops > prior)
    })
    assert.deepEqual(state.calls.slice(start), ['getShop'])
  })
}

/** 从商品码直达而非预先写入授权，测试冲突引用、断线、迟到响应与许可到期。 */
export async function scene({ api, build, template }) {
  await runMini(api, build.mini, async mini => {
    const path = 'browse/product/index'
    const daily = await api.product('DAILY')
    await mini.visit(path, { scene: daily.id })
    await mini.see(daily.title)
    await mini.see('立即购买')
    const before = mini.state.calls.length
    await mini.visit(path, { scene: daily.id, id: 'x' })
    await mini.see('回首页')
    await mini.idle()
    assert.ok(!mini.has('立即购买') && !mini.state.calls.slice(before).includes('getProduct'))
    const item = await api.product('PRIVATE')
    await mini.visit(path, { scene: item.id })
    await mini.see('访问条件')
    assert.ok(!mini.has(item.title))
    await mini.tap('确认已满')
    await mini.see(item.title)
    await mini.tap('选择规格')
    await mini.see('关闭')
    await mini.idle()
    // 有腾讯工具时同时核对最终模板；普通运行仍检查 Taro 交付给页面的数据及请求序列。
    template?.check(mini, true, item.title)
    mini.state.offline = true
    await mini.pulse()
    await mini.see('重新加载')
    assert.ok(!mini.has(item.title) && !mini.has('立即购买'))
    template?.check(mini, false, item.title)
    mini.state.offline = false
    await holdShop(mini, () => mini.tap('重新加载'), async () => {
      assert.ok(!mini.has(item.title))
      template?.check(mini, false, item.title)
    })
    await mini.see(item.title)
    if (!mini.has('关闭')) await mini.tap('选择规格')
    await mini.see('关闭')
    const previous = await api.request('getShop')
    assert.ok(previous.privateEnabled && previous.otcEnabled)
    await api.control('expire')
    await mini.pulse()
    const current = await api.request('getShop')
    assert.ok(!current.privateEnabled && !current.otcEnabled)
    assert.equal(previous.revision, current.revision)
    assert.ok(!mini.has(item.title) && !mini.has('已确认成年') && !mini.has('关闭'))
    template?.check(mini, false, item.title)
  })
}
