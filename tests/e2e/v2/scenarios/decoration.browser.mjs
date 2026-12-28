/** 从 tests/e2e/v2 执行 pnpm test decoration。每轮只写隔离实例，任一步骤失败由运行器报告位置。 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { buyer } from '../buyer/checkout.mjs'
import { login } from '../operator/actions.mjs'
import { staffSessions } from '../operator/staff.mjs'
import { root } from '../support/paths.mjs'
import { inspect, inspectStorage } from '../support/ui.mjs'
import { runMini } from '../wechat/runtime.mjs'

export const title = '本店装修断线恢复、草稿隔离、两次发布、回退与撤回'

const sample = join(root, 'docs/assets/plan-45/home-example.json')
const components = JSON.parse(readFileSync(sample, 'utf8'))
const draftName = '夏日护理内部方案'

/** 浏览器始终通过有权账号进入，等待初始请求返回，防止把加载过程当作空店。 */
async function studio(ui) {
  await ui.nav('门店经营')
  await ui.click('商城装修')
  const name = ui.page.getByLabel('页面名称', { exact: true })
  await expect(name).toBeVisible()
  return name
}

/** 只丢弃首次创建的成功回包。两次均由真实服务处理，回执应指向同一草稿与修订号。 */
async function createAfterDisconnect(ui, network) {
  const writes = []
  network.intercept = async (name, route, url) => {
    if (name !== 'updateStorePages') return false
    const response = await route.fetch({ url, maxRetries: 0, maxRedirects: 0 })
    assert.equal(response.status(), 200)
    const { data } = await response.json()
    assert.equal(data.revision, 2)
    assert.equal(data.pages.length, 1)
    assert.deepEqual(data.pages[0].components, components)
    writes.push(route.request().headers()['x-request-id'])
    if (writes.length === 1) await route.abort('connectionreset')
    else await route.fulfill({ response })
    return true
  }
  try {
    await ui.click('创建草稿')
    await ui.button('重试原操作').waitFor()
    await inspect(ui.page)
    await ui.click('重试原操作')
    await ui.see('草稿已创建')
    assert.ok(writes.length === 2 && writes[0] && writes[0] === writes[1])
  } finally {
    network.intercept = undefined
  }
}

/** 对照公开快照与实际渲染。新访客不继承商品缓存，也不得获知内部名称。 */
async function verifyHome({ api, open }, revision, expected) {
  const { home } = await api.request('getShop')
  assert.deepEqual(home, revision ? { pageId: 2, revision, components: expected } : null)
  await open('buyer', async page => {
    const ui = buyer(page)
    await ui.see('云柔洁面巾')
    assert.ok(!(await ui.body()).includes(draftName))
    if (!revision) {
      await ui.see('按需选择，安心使用')
      await expect(page.locator('.home-block:visible')).toHaveCount(0)
    } else {
      await expect(page.locator('.home-block:visible')).toHaveCount(expected.length)
      await expect(ui.text('健康服务')).toHaveCount(expected.length === 5 ? 1 : 0)
      await ui.press('暂停轮播')
      await ui.button('下一张').click()
      await ui.see('日用好物')
      const input = page.getByPlaceholder('输入关键词搜索')
      await input.fill('无匹配的测试商品')
      await ui.see('没有找到商品')
      await ui.press('清空搜索', page.locator('.shop-empty:visible'))
      await expect(input).toHaveValue('')
      await ui.see('云柔洁面巾')
      await expect(page.locator('.home-block:visible')).toHaveCount(expected.length)
    }
    await inspect(page)
    await inspectStorage(page)
  })
}

/** 只使用已编译的本机微信包与离线宿主。宿主派发真实按钮事件，不验证真机触控和平台资质。 */
async function verifyMini({ api, build }) {
  await runMini(api, build.mini, async mini => {
    await mini.visit('pages/home/index')
    await mini.see('云柔洁面巾')
    await mini.see('健康服务')
    await mini.tap('暂停轮播')
    await mini.see('开始轮播')
    assert.ok(!mini.has(draftName))
  })
}

/** 店长编辑旧版本期间，店主已更新同店草稿。保留店长未保存的内容，主动重读后才切换到新版。 */
async function staleDraft(enter, owner) {
  await enter('MANAGER', async manager => {
    const input = await studio(manager)
    await expect(input).toHaveValue(draftName)
    await owner.page.getByLabel('页面名称', { exact: true }).fill('店主新稿')
    await owner.click('保存草稿')
    await owner.see('草稿已保存')
    await input.fill('店长未提交稿')
    await manager.click('保存草稿')
    await manager.button('重新读取').waitFor()
    await expect(input).toHaveValue('店长未提交稿')
    await manager.click('重新读取')
    await manager.click('确认重新读取')
    await expect(input).toHaveValue('店主新稿')
  })
}

/** 发布与撤回按每次写入的真实版本核账。模拟时间只作用于运营台自动保存，不推进服务端时间。 */
export async function run(context) {
  const { api, open, build } = context
  const enter = await staffSessions(context, ['MANAGER', 'CATALOG'])
  await enter('CATALOG', async (ui, network) => {
    await expect(ui.page.getByRole('link', { name: '门店经营' })).toHaveCount(0)
    assert.equal(network.count('getStorePages'), 0)
  })
  await enter('OWNER', async (ui, network) => {
    const { page } = ui
    await page.clock.install()
    const name = await studio(ui)
    await page.locator('input[type=file]').setInputFiles(sample)
    await expect(page.locator('.studio-item')).toHaveCount(5)
    await name.fill(draftName)
    await ui.click('预览')
    await ui.click('受限访客')
    await ui.click('下一张')
    await inspect(page)
    await page.keyboard.press('Escape')
    assert.equal(network.count('updateStorePages'), 0)
    await createAfterDisconnect(ui, network)
    await verifyHome(context, null)
    await ui.click('发布为首页')
    await ui.click('确认发布')
    await ui.see('已发布为首页')
    // 覆盖率模式只构建两个浏览器副本，普通验收同时读取真实微信产物。
    if (build.mini) await verifyMini(context)
    // 发布冷却期间尚未启用自动保存，必须先等写锁释放再推进时钟。
    await expect(ui.button('撤回首页')).toBeEnabled()
    await ui.click('图片广告 5')
    await ui.click('删除')
    await expect(page.locator('.studio-item')).toHaveCount(4)
    await expect(ui.button('发布为首页')).toBeDisabled()
    await expect(ui.button('保存草稿')).toBeEnabled()
    await page.clock.fastForward(31000)
    await ui.see('草稿已保存')
    assert.equal(network.count('updateStorePages'), 4)
    await verifyHome(context, 3, components)
    await ui.click('发布为首页')
    await ui.click('确认发布')
    await ui.see('已发布为首页')
    await verifyHome(context, 5, components.slice(0, 4))
    await open('operator', async other => {
      const second = await login(api, other, 'songyu')
      await expect(await studio(second)).toHaveValue('')
      await second.see('固定首页')
      await inspectStorage(other, true)
    })
    assert.equal((await api.request('getShop', { headers: { 'X-Shop-Code': 'songyu' } })).home, null)
    await ui.click('回退上一版')
    await ui.click('确认回退')
    await ui.see('已回退到上一版首页')
    await verifyHome(context, 6, components)
    await ui.click('撤回首页')
    await ui.click('确认撤回')
    await ui.see('已撤回到固定首页')
    await verifyHome(context, null)
    await staleDraft(enter, ui)
  })
}
