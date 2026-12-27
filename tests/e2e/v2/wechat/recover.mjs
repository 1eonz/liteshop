/** 进程丢失、平台重复通知和退款响应丢失的完整恢复。前后端均只处理同一笔订单。 */
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { bounded } from '../support/sandbox.mjs'
import { duringRequest, inspect } from '../support/ui.mjs'
import { login, logout } from '../operator/actions.mjs'
import { runMini } from './runtime.mjs'

/** 只有子进程在原生收银台事件内结束才允许模拟迟到的两次相同平台通知。 */
async function interrupt(api) {
  const child = fork(new URL('./interrupted.mjs', import.meta.url), [], {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true, execArgv: [],
  })
  let reached = false
  child.once('message', event => { reached = event === 'cashier' })
  try {
    const exit = once(child, 'exit')
    child.send(api.origin)
    const [code] = await bounded(exit, 35000)
    assert.ok(code === 0 && reached)
  } finally {
    if (child.exitCode === null) child.kill()
  }
  await api.request('wechatCallback', { body: {} })
  await api.request('wechatCallback', { body: {} })
  assert.deepEqual(await api.control('counters'), [1, 1, 0])
}

/** 先取消二次确认再提交，故意丢失渠道回复。未决期间禁用第二笔退款，按原结果核对。 */
async function refund(api, page, network) {
  const { click, see, dialog } = await login(api, page)
  await click('查看工单')
  await see('整单退款')
  const message = '本机退回原单'
  await dialog().locator('textarea').fill(message)
  await click('整单原路退款')
  await see('核对整单退款')
  await inspect(page)
  await page.keyboard.press('Escape')
  await see('工单详情')
  assert.equal(await dialog().locator('textarea').inputValue(), message)
  assert.equal(network.count('replyTicket'), 0)
  await click('整单原路退款')
  await api.control('drop-refund')
  await duringRequest(network, 'replyTicket', () => click('确认整单退款', dialog()), async () => {
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('dialog[open]').count(), 2)
  })
  await see('退款中')
  assert.ok(!(await dialog().innerText()).includes('已退款'))
  await inspect(page)
  assert.equal(network.count('replyTicket'), 1)
  await api.control('reconcile')
  await click('重新核对原单', dialog())
  await see('已退款')
  await see('已处理')
  assert.deepEqual(await api.control('refund-counts'), [1, 1])
  await click('关闭', dialog())
  // 退款由后台补偿任务确认，原单查询仅刷新当前工单。显式更新工作台，分别核对待办和退款状态。
  await click('刷新')
  await see('暂无待处理工单')
  assert.equal(network.count('replyTicket'), 1)
  await logout({ click, see, page })
}

/** 重开只知道订单引用，登录前无内容，登录后只读取已入账原单。买家申请未发货整单原路退。 */
export async function recover({ api, build, open }) {
  await interrupt(api)
  const orders = (await api.admin('listAdminOrders')).list
  assert.equal(orders.length, 1)
  const { id } = orders[0]
  await runMini(api, build.wechat, async mini => {
    await mini.visit('orders/detail/index', { id })
    await mini.see('微信登录')
    assert.ok(!mini.has('云柔洁面巾') && !mini.has('49.80') && !mini.state.logins)
    await mini.tap('微信登录')
    await mini.see('已支付')
    assert.ok(mini.has('49.80') && mini.has('云柔洁面巾') && !mini.has('13000000000'))
    assert.ok(!mini.state.cashiers && !mini.has('继续支付') && !mini.has('微信支付'))
    await mini.tap('申请整单退款')
    await mini.see('提交申请')
    const field = mini.tree().find(item => item.node.cl?.includes('order-support__message'))
    await mini.emit(field.node, 'input', { value: '本机退回原单', cursor: 6 })
    await mini.tap('提交申请')
    await mini.see('待处理')
    await open('operator', (page, network) => refund(api, page, network))
    await mini.tap('刷新')
    await mini.see('已退款')
    assert.ok(mini.has('已取消'))
  })
  assert.deepEqual(await api.control('counters'), [2, 1, 0])
  const summary = await api.admin('getSummary')
  assert.deepEqual([summary.orderCount, summary.paidCents, summary.pendingShipment], [1, 0, 0])
}
