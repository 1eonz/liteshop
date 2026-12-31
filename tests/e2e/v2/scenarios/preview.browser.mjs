/** 在 tests/e2e/v2 运行 pnpm test preview。本机 H5 手输短时码，微信体验版真实扫码仍需另验。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { buyer } from '../buyer/checkout.mjs'
import { login } from '../operator/actions.mjs'
import { provisionStaff, signInEmployee } from '../operator/staff.mjs'
import { inspect, inspectStorage, screen } from '../support/ui.mjs'

export const title = '手机商家权限、本店草稿限时预览与撤销失效'
const draftName = '仅供店主维护的草稿名'
const heading = '隔离门店新布局'

/** 以全新文档打开手机商家入口。商品岗直接请求设置页，必须回到目录且不能读取任何草稿。 */
async function checkMobileRole({ api, open }) {
  const { CATALOG } = await provisionStaff(api, ['CATALOG'])
  await open('operator', async (page, network, origin) => {
    await page.setViewportSize({ width: 320, height: 768 })
    await page.goto('about:blank')
    await page.goto(origin + '/#/mobile/settings')
    await signInEmployee(screen(page), CATALOG)
    await expect(page).toHaveURL(/#\/mobile\/products$/)
    await expect(page.getByRole('button', { name: '更多' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    assert.equal(network.count('getStorePages'), 0)
    await inspect(page)
    await inspectStorage(page, true)
  })
}

/** 通过真实编辑器导入并保存未发布布局。预览场景码只留在当前测试函数内，不写入链接或截图。 */
async function issue(ui, network) {
  await ui.nav('门店经营')
  await ui.click('商城装修')
  const layout = [
    { id: 1, type: 'RICH_TEXT', version: 1, preset: 'PLAIN', text: heading, align: 'CENTER', emphasis: true },
    { id: 2, type: 'PRODUCT_ROW', version: 1, preset: 'TINT', source: 'DAILY', count: 4 },
  ]
  await ui.page.locator('input[type=file]').setInputFiles({
    name: 'example.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(layout)),
  })
  await expect(ui.page.locator('.studio-item')).toHaveCount(2)
  await ui.page.getByLabel('页面名称', { exact: true }).fill(draftName)
  await expect(ui.button('限时预览')).toBeDisabled()
  await ui.click('创建草稿')
  await ui.see('草稿已创建')
  await ui.click('限时预览')
  await ui.click('签发预览码', ui.dialog())
  const code = await ui.dialog().getByLabel('预览场景码').inputValue()
  assert.ok(/^[0-9a-f]{32}$/.test(code))
  assert.equal(network.count('createStorePreview'), 1)
  return code
}

/** 店主撤销后，已打开的页面自动撤下，重新输入同一码仍不可读。只推进前端的 15 秒复核定时器。 */
async function previewAndRevoke(page, network, origin, code, owner) {
  await page.goto('about:blank')
  await page.goto(origin + '/#/service/preview/index')
  const ui = buyer(page)
  await ui.see('本店装修预览')
  await page.clock.install()
  // Taro 的外层宿主同样保留占位文字，只通过可见的原生密码框输入。
  const field = page.locator('input[type=password]:visible')
  await field.fill(code)
  await ui.press('打开预览')
  await ui.see('未发布 · 只读预览')
  await ui.see(heading)
  await ui.see('横滑商品 · 示例商品 × 4')
  assert.ok(!(await ui.body()).includes(draftName) && !page.url().includes(code))
  assert.equal(network.count('openStorePreview'), 1)
  await inspectStorage(page)
  await owner.click('立即撤销', owner.dialog())
  await owner.see('预览码已撤销。')
  await page.clock.fastForward(16000)
  await ui.see('授权已失效或暂时无法核验，请重新获取预览码。')
  await expect(ui.text(heading)).toHaveCount(0)
  await expect(field).toHaveValue('')
  await field.fill(code)
  await ui.press('打开预览')
  await expect.poll(() => network.count('openStorePreview')).toBe(3)
  await ui.see('授权已失效或暂时无法核验，请重新获取预览码。')
  await expect(ui.text(heading)).toHaveCount(0)
  await inspectStorage(page)
}

/** 店主和预览者始终使用不同的浏览器会话。两次独立访客读取都应保持原来的固定首页。 */
export async function run(context) {
  const { api, open } = context
  await checkMobileRole(context)
  await open('operator', async (page, network) => {
    const owner = await login(api, page)
    const code = await issue(owner, network)
    assert.equal((await api.request('getShop')).home, null)
    await open('buyer', (mobile, traffic, origin) => previewAndRevoke(mobile, traffic, origin, code, owner))
    assert.equal(network.count('revokeStorePreview'), 1)
    assert.equal(network.count('updateStorePages'), 1)
    assert.equal((await api.request('getShop')).home, null)
    await inspectStorage(page, true)
  })
}
