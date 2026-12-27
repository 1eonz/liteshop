/** 浏览器验收共享交互。跨步骤等待依据页面状态或请求数量，测试不读取组件内部状态。 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { expect } from '@playwright/test'
import { bounded } from './sandbox.mjs'

const require = createRequire(import.meta.url)

/** Taro 切页会保留已隐藏的节点，只在可见区域查找文字和控件。 */
export function screen(page) {
  const text = label => page.getByText(label, { exact: true }).filter({ visible: true }).first()
  const button = (name, root = page) => root.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).last()
  const body = () => page.locator('body').innerText()
  const see = label => text(label).waitFor()
  const click = (name, root) => button(name, root).click()
  const tab = name => text(name).click()
  const nav = name => page.getByRole('link', { name, exact: true }).click()
  const dialog = () => page.locator('dialog[open]').last()
  return { page, text, button, body, see, click, tab, nav, dialog }
}

/** 对当前语义树做 WCAG 2.1 A/AA 自动检查，结果仅提取规则名，不保留明细或表单内容。 */
export async function inspect(page) {
  if (!await page.evaluate(() => !!window.axe)) {
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
  }
  const report = await page.evaluate(async () => {
    const roots = [document.documentElement, ...document.querySelectorAll('main, dialog[open]')]
    const { violations } = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    })
    return {
      overflow: roots.some(root => root.scrollWidth > root.clientWidth + 1),
      violations: violations.map(rule => rule.id),
    }
  })
  assert.equal(report.overflow, false)
  assert.deepEqual(report.violations, [])
}

/** 只允许本机买家的模拟设备标识留存。验证名称与示例个人数据，禁止打印存储内容。 */
export async function inspectStorage(page, operator = false) {
  const safe = await page.evaluate(operator => {
    const entries = [...Object.entries(localStorage), ...Object.entries(sessionStorage)]
    if (document.cookie || operator && entries.length) return false
    return entries.every(([key, value]) => !/token|address|openid|agepass|payment|password/i.test(key)
      && !/13000000000|温感按摩器|轻巧款|手填测试|测试路|\.eyJ/.test(value))
  }, operator)
  assert.equal(safe, true)
}

/** 暂停下一次指定请求，测试在恢复前检查锁定、草稿或遮挡。即使断言失败也要放行请求。 */
export async function duringRequest(network, operation, trigger, inspectPending) {
  const entered = Promise.withResolvers()
  const release = Promise.withResolvers()
  network.intercept = async name => {
    if (name !== operation) return false
    entered.resolve()
    await bounded(release.promise)
    return false
  }
  try {
    await trigger()
    await bounded(entered.promise)
    await inspectPending()
  } finally {
    network.intercept = undefined
    release.resolve()
  }
}

/** 只在服务端已确认写入后丢弃首个响应。第二次必须复用请求标识和同一个业务资源。 */
export function disconnectAfterCommit(network, operation) {
  const writes = []
  network.intercept = async (name, route, url) => {
    if (name !== operation) return false
    const response = await route.fetch({ url, maxRedirects: 0, maxRetries: 0 })
    assert.equal(response.status(), 200)
    const key = route.request().headers()['x-request-id']
    const id = (await response.json()).data.id
    assert.ok(key && id)
    writes.push({ key, id })
    if (writes.length === 1) await route.abort('connectionreset')
    else await route.fulfill({ response })
    return true
  }
  return () => {
    network.intercept = undefined
    assert.equal(writes.length, 2)
    assert.ok(writes[0].key === writes[1].key && writes[0].id === writes[1].id)
  }
}

/** 浏览器时间前进一轮门店复核，使用操作数量等待请求发出，不能用主机时间替代页面时钟。 */
export async function pulse(page, network) {
  const initial = network.count('getShop')
  await page.clock.fastForward(31000)
  await expect.poll(() => network.count('getShop')).toBeGreaterThan(initial)
}
