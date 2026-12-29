/** 在静态 out 与独立本机编辑入口检查交互。测试不发送表单资料，不改真实项目文件。 */
import { chromium, expect } from '@playwright/test'
import { Buffer } from 'node:buffer'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { join, extname } from 'node:path'

const require = createRequire(import.meta.url)
const types = {
  '.html': 'text/html;charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain',
  '.xml': 'text/xml',
}
const files = new Map()
for (const filename of readdirSync('out', { recursive: true })) {
  const ext = extname(filename)
  if (!types[ext]) continue
  const key = '/' + filename.replaceAll('\\', '/')
  const body = readFileSync(join('out', filename))
  if (['.html', '.js', '.txt'].includes(ext))
    assert.ok(!body.includes('/__site') && !body.includes('/__build') && !body.includes('127.0.0.1:4191'))
  files.set(key, { body, type: types[ext] })
}
const server = createServer((req, res) => {
  // Next 静态页面使用编码后的 [slug] 脚本路径。只映射内存中的构建清单，不按 URL 读取磁盘路径。
  const path = decodeURI(req.url.split('?')[0]).replace(/\/$/, '/index.html')
  const file = files.get(path)
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': file.type })
  res.end(file.body)
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ args: ['--no-proxy-server'] })
const errors = []
mkdirSync('test-results', { recursive: true })
/** 除本轮静态服务与编辑器外拒绝任何访问。 */
async function newPage(width) {
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    reducedMotion: 'reduce',
    locale: 'zh-CN',
  })
  page.setDefaultTimeout(9000)
  page.on('pageerror', (error) => errors.push(error.name))
  await page.route('**/*', (route) => {
    const domain = new URL(route.request().url()).origin
    if (domain === origin || domain === 'http://127.0.0.1:4191') return route.continue()
    errors.push('不允许的站外请求')
    return route.abort()
  })
  return page
}
/** 验证静态构建页面只有一个主标题、无横向溢出，并通过 WCAG 2.1 A/AA 自动检查。 */
async function inspect(page) {
  await expect(page.locator('h1')).toHaveCount(1)
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
  const result = await page.evaluate(async () => {
    const { violations } = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    })
    return {
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      issues: violations.map((v) => [v.id, v.nodes[0].target]),
    }
  })
  assert.deepEqual(result, { overflow: false, issues: [] })
}
try {
  for (const width of [320, 390, 1366]) {
    const page = await newPage(width)
    for (const path of ['/', '/about/', '/products/', '/contact/']) {
      await page.goto(origin + path, { waitUntil: 'networkidle' })
      await inspect(page)
      if (path === '/') {
        await page.screenshot({ path: 'test-results/site-' + width + '.png' })
        if (width === 320) {
          const menu = page.getByRole('button', { name: '菜单' })
          await menu.focus()
          await page.keyboard.press('Enter')
          await expect(page.locator('#brand-nav')).toBeVisible()
          await page.keyboard.press('Escape')
          await expect(menu).toBeFocused()
        }
      }
      if (path === '/contact/') {
        await page.locator('summary').first().click()
        await expect(page.locator('details[open]')).toHaveCount(1)
        await page.getByLabel('咨询内容').fill('本机测试')
        await page.getByRole('button', { name: '复制咨询内容' }).click()
        await expect(page.getByRole('status')).not.toBeEmpty()
      }
    }
    await page.close()
    console.log('通过 4 个静态页面和宽度检查', width)
  }
  if (process.argv.includes('--studio')) {
    const page = await newPage(1366)
    await page.goto('http://127.0.0.1:4191/', { waitUntil: 'networkidle' })
    const canvas = page.frameLocator('iframe')
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveCount(1)
    await page.screenshot({ path: 'test-results/studio.png' })
    const button = (name) => page.getByRole('button', { name, exact: true })
    await button('复制').click()
    await expect(page.locator('.studio-outline button')).toHaveCount(5)
    await button('下移').click()
    await button('撤销').click()
    await button('重做').click()
    await button('移除区块').click()
    await button('图文介绍').click()
    await page.getByLabel('标题', { exact: true }).fill('本机新内容')
    await expect(canvas.getByText('本机新内容', { exact: true })).toBeVisible()
    await button('手机').click()
    await button('预览').click()
    await expect(button('退出预览')).toBeVisible()
    await button('退出预览').click()
    await expect(button('保存')).toBeEnabled()
    const download = page.waitForEvent('download')
    await button('导出').click()
    const exported = await download
    assert.equal(exported.suggestedFilename(), 'brand-site.json')
    page.on('dialog', (dialog) => dialog.accept())
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
    await expect(page.getByRole('status')).toContainText('请检查')
    await expect(canvas.getByText('本机新内容', { exact: true })).toBeVisible()
    await button('重新读取').click()
    await expect(button('保存')).toBeDisabled()
    console.log('通过 画布、复制、排序、移除、撤销重做、手机预览与错误恢复')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.close()
  server.closeAllConnections()
}
