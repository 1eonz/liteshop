/** 桌面商品检索使用真实本机列表。只改变旧查询的送达顺序，验证键盘连按、改词与空结果恢复。 */
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { login, logout } from '../operator/actions.mjs'
import { bounded } from '../support/sandbox.mjs'
import { inspect } from '../support/ui.mjs'

export const title = '商品搜索合并连续回车，迟到响应不覆盖新结果，空态可清除筛选'

/** 仅暂扣第一种商品的结果，保持新关键词可查询。通过真实响应确认检索词对应两件不同的样例商品。 */
async function changePendingKeyword(ui, network, input, rows) {
  const { page } = ui
  const submit = ui.button('搜索商品')
  const earlier = '云柔洁面巾'
  const latest = '青柚净手液'
  const before = network.count('listAdminProducts')
  const ready = Promise.withResolvers()
  const release = Promise.withResolvers()
  network.intercept = async (name, route, url) => {
    if (name !== 'listAdminProducts' || new URL(url).searchParams.get('q') !== earlier) return false
    const response = await route.fetch({ url, maxRedirects: 0, maxRetries: 0 })
    assert.equal(response.status(), 200)
    assert.deepEqual((await response.json()).data.list.map(product => product.title), [earlier])
    ready.resolve()
    await bounded(release.promise)
    await route.fulfill({ response })
    return true
  }

  try {
    await input.fill(earlier)
    await input.press('Enter')
    await bounded(ready.promise)
    await expect(submit).toBeDisabled()
    await expect(submit).toHaveAttribute('aria-busy', 'true')
    await expect(page.getByRole('progressbar', { name: '正在加载' })).toBeVisible()
    await input.press('Enter')
    await input.press('Enter')
    assert.equal(network.count('listAdminProducts'), before + 1)

    // 提交新词才能触发下一次查询。若仍把整个表单锁定，操作员将只能等待慢查询超时。
    await input.fill(latest)
    await expect(submit).toBeEnabled()
    assert.equal(network.count('listAdminProducts'), before + 1)
    await input.press('Enter')
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText(latest)
    await expect(submit).toBeEnabled()

    // 先注册浏览器响应事件，确认旧列表已经抵达，再经过页面可访问性检查等待界面完成更新。
    const late = page.waitForResponse(response => new URL(response.url()).searchParams.get('q') === earlier)
    release.resolve()
    assert.equal(await (await late).finished(), null)
    await inspect(page)
    await expect(input).toHaveValue(latest)
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText(latest)
    assert.equal(network.count('listAdminProducts'), before + 2)
  } finally {
    release.resolve()
    network.intercept = undefined
  }
}

/** 空态从页面提供的清除入口恢复，核对原有商品重现且输入清空。退出时由公共助手核验浏览器存储。 */
export async function run({ api, open }) {
  await open('operator', async (page, network) => {
    const ui = await login(api, page)
    await ui.nav('商品与批次')
    const input = page.getByRole('searchbox', { name: '商品关键词' })
    const rows = page.locator('main tbody tr')
    await ui.see('云柔洁面巾')
    await ui.see('青柚净手液')
    const total = await rows.count()
    await expect(input).toHaveAttribute('maxlength', '64')
    await changePendingKeyword(ui, network, input, rows)
    await input.fill('sample-empty-product')
    await ui.click('搜索商品')
    await ui.see('暂无符合条件的商品')
    await expect(rows).toHaveCount(0)
    await inspect(page)
    await ui.click('清除筛选')
    await expect(input).toHaveValue('')
    await expect(rows).toHaveCount(total)
    await ui.see('云柔洁面巾')
    await ui.see('青柚净手液')
    await logout(ui)
  })
}
