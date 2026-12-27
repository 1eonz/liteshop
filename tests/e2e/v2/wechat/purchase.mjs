/** 微信购买步骤复用于正常收货、拒绝授权及支付中断，金额根据固定种子独立计算。 */
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { until } from './runtime.mjs'

/** 验证选择地址被拒绝时首个手填字段仍在。剩余资料只通过页面 input 事件补齐。 */
async function manualAddress(mini) {
  const fields = () => mini.tree().filter(item => item.node.cl?.includes('address-fields__input'))
  assert.equal(fields().length, 6)
  const values = ['手填测试', '13000000000', '浙江省', '杭州市', '西湖区', '测试路一号']
  for (const [i, value] of values.entries()) {
    await mini.emit(fields()[i].node, 'input', { value, cursor: value.length })
    if (i === 0) {
      await mini.tap('使用微信收货地址')
      await mini.see('未能获取微信地址，已保留手填内容')
      assert.ok(JSON.stringify(fields()[0].node).includes(value))
    }
  }
}

/** 选两份 100 抽洁面巾，每份 21.90 元。登录和地址授权只在买家点击后发生，拒绝后需要主动恢复。 */
export async function createOrder(mini) {
  const { state, visit, enter, tap, see, has, config } = mini
  await visit(config.pages[0])
  await see('云柔洁面巾')
  assert.equal(state.logins, 0)
  await enter('云柔洁面巾')
  await tap('选择规格')
  await see('关闭')
  await tap('100 抽')
  await tap('+')
  await see('21.90')
  await tap('立即购买')
  await tap('微信登录')
  if (state.refuse) {
    await until(() => state.logins === 1 && mini.find('微信登录'))
    assert.ok(!has('核算运费与总额') && !state.calls.includes('login'))
    // 两次独立登录之间保留业务层约定的 1 秒防抖间隔。
    await delay(1050)
    await tap('微信登录')
  }
  await until(() => !has('微信登录') && has('21.90') && mini.find('立即购买'))
  assert.equal(state.logins, state.refuse ? 2 : 1)
  assert.equal(state.calls.filter(name => name === 'login').length, 1)
  await enter('立即购买')
  await see('核算运费与总额')
  if (state.refuse) await manualAddress(mini)
  else await tap('使用微信收货地址')
  await mini.idle()
  assert.equal(state.addresses, 1)
  await tap('核算运费与总额')
  await see('提交订单')
  assert.ok(has('43.80') && has('6.00') && has('49.80'))
  await enter('提交订单')
  await see('待付款')
  assert.equal(state.storage.size, 0)
  assert.ok(!has('模拟支付'))
  const number = mini.content().match(/Q[A-F0-9]{32}/)?.[0]
  assert.ok(number)
  return number
}

/** 首次取消不能入账；第二次需买家再次操作，服务端必须延用原支付尝试。 */
export async function pay(mini, number) {
  await mini.tap('微信支付')
  await mini.see('继续支付')
  assert.equal(mini.state.cashiers, 1)
  assert.ok(mini.has('待付款') && mini.has(number))
  // 支付动作防抖 800 毫秒，取消确认出现后再模拟下一次明确操作。
  await delay(850)
  await mini.tap('继续支付')
  await mini.see('已支付')
  assert.ok(mini.has(number) && !mini.has('13000000000'))
  assert.equal(mini.state.cashiers, 2)
  assert.equal(mini.state.storage.size, 0)
}
