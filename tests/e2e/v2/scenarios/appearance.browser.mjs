/** 从 tests/e2e/v2 运行 pnpm test appearance。冷首访和装修分别打开全新浏览器上下文，发布只写本次隔离店。 */
import assert from 'node:assert/strict'
import { readFileSync, realpathSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import { expect } from '@playwright/test'
import { buyer } from '../buyer/checkout.mjs'
import { root } from '../support/paths.mjs'
import { inspect, inspectStorage } from '../support/ui.mjs'

export const title = '商城冷首访脚本预算、四个导航页及装修横滑与键盘切换'

/** 商品出现并且网络空闲后再取清单。每次加载单独压缩，计入异步脚本，不混入随后注入的 axe。 */
async function checkFirstVisit(page, directory) {
  await page.waitForLoadState('networkidle')
  const paths = await page.evaluate(() => performance.getEntriesByType('resource')
    .map(entry => new URL(entry.name).pathname)
    .filter(path => path.endsWith('.js')))
  assert.ok(paths.length > 0)
  const base = realpathSync(directory)
  let bytes = 0
  for (const path of paths) {
    // 只读取本轮普通包或覆盖率副本中已请求的脚本。先核实相对位置，再防止链接指向目录之外。
    const local = resolve(base, '.' + path)
    assert.ok(local.startsWith(base + sep))
    const file = realpathSync(local)
    assert.ok(file.startsWith(base + sep) && file.endsWith('.js'))
    bytes += gzipSync(readFileSync(file)).length
  }
  console.log('商城冷首访脚本 gzip 字节', bytes)
  assert.ok(bytes > 0 && bytes <= 200 * 1024)
}

/** 逐页等待当前标签特有的控件，避免页面栈中上一个同名商品或登录按钮掩盖切换失败。 */
async function checkTabs(ui) {
  const { page } = ui
  await inspect(page)
  await ui.tab('分类')
  await page.locator('.catalog-tabs:visible').waitFor()
  await ui.see('云柔洁面巾')
  await inspect(page)
  await ui.tab('购物车')
  await ui.see('本地模拟登录')
  await inspect(page)
  await ui.tab('我的')
  await ui.see('我的订单')
  await inspect(page)
  await inspectStorage(page)
}

/** 从图片中心附近向左拖过换帧阈值。拖动须暂停并留在本页，键盘按钮依次切回首帧和第二帧。 */
async function checkCarousel(ui) {
  const { page } = ui
  await ui.see('护理时光')
  await ui.see('暂停轮播')
  const viewport = page.locator('.slide-viewport:visible')
  const box = await viewport.boundingBox()
  assert.ok(box && box.width > 0)
  const y = box.y + box.height / 3
  await page.mouse.move(box.x + box.width * 0.75, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.25, y, { steps: 8 })
  await page.mouse.up()
  await ui.see('日用好物')
  await ui.see('开始轮播')
  await ui.button('上一张').press('Enter')
  await ui.see('护理时光')
  await ui.button('下一张').press('Space')
  await ui.see('日用好物')
  await ui.see('开始轮播')
  await inspect(page)
  // 第二张配置为全部分类。重新点图应解除上一次拖动带来的误触保护，并进入目标列表。
  await ui.press('日用好物', viewport)
  const tabs = page.locator('.catalog-tabs:visible')
  await expect(ui.button('全部', tabs)).toHaveAttribute('aria-pressed', 'true')
  await ui.see('云柔洁面巾')
  await inspectStorage(page)
}

/** 使用实际编译的 H5 和本机接口，先测默认首页，再在同店发布五组件样例。失败由运行器记录代码位置。 */
export async function run({ api, open, build }) {
  await open('buyer', async page => {
    const ui = buyer(page)
    await ui.see('云柔洁面巾')
    await checkFirstVisit(page, build.buyer)
    await checkTabs(ui)
  })
  const components = JSON.parse(readFileSync(join(root, 'docs/assets/plan-45/home-example.json'), 'utf8'))
  const draft = await api.admin('updateStorePages', {
    body: { action: 'CREATE', revision: 1, name: '轮播交互验收', components },
  })
  await api.admin('updateStorePages', {
    body: { action: 'PUBLISH', revision: draft.revision, pageId: draft.pages[0].pageId },
  })
  await open('buyer', page => checkCarousel(buyer(page)))
}
