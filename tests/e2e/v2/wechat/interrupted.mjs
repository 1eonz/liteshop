/** 本文件仅由 recover.mjs 作为独立微信进程调用。收银台已调起时直接退出，不执行应用层清理。 */
import assert from 'node:assert/strict'
import { output } from '../support/paths.mjs'
import { createOrder } from './purchase.mjs'
import { runMini } from './runtime.mjs'

process.once('message', async origin => {
  // 只能继承父进程独占的回环服务，向父进程只汇报已进入收银台，不传递会话或付款参数。
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/)
  assert.ok(![8110, 4180, 4181].includes(Number(new URL(origin).port)))
  await runMini({ origin, wechat: true }, output.wechat, async mini => {
    await createOrder(mini)
    mini.state.interrupt = () => process.send('cashier', () => process.exit(0))
    await mini.tap('微信支付')
    // 未进入原生回调就失败；这里的超时只用于防止失联，不作为成功判据。
    await new Promise((_, reject) => setTimeout(() => reject(new Error('未调起收银台')), 16000))
  })
})
