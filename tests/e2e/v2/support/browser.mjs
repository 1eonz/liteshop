/** Playwright 只读取本轮指定的静态构建。浏览器看到原开发来源，任何网络连接都改送随机回环端口。 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { join, extname } from 'node:path'
import { chromium } from '@playwright/test'
import { exampleApi, localApi, site } from './paths.mjs'
import { operation } from './sandbox.mjs'

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg',
}

/** 只从静态目录构建路径表，不通过请求内容拼接文件名。覆盖率映射、配置与源码不会被下载。 */
async function serveStatic(directory) {
  const files = new Map()
  for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    const type = types[extname(file.name)]
    if (!type || !file.isFile()) continue
    const path = join(file.parentPath, file.name)
    const key = path.slice(directory.length).replaceAll('\\', '/')
    files.set(key, { type, body: readFileSync(path) })
  }
  assert.ok(files.has('/index.html'))
  const server = createServer((request, response) => {
    const path = request.url.split('?')[0]
    const file = files.get(path === '/' ? '/index.html' : path)
    if (request.method !== 'GET' || !file) return response.writeHead(404).end()
    response.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-store' })
    response.end(file.body)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  /** 等待监听器关闭，避免场景结束后仍保留前端连接。 */
  async function close() {
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  }
  return { origin: 'http://127.0.0.1:' + server.address().port, close }
}

/** 正式 H5 全程只放行构建门店的匿名公开请求。模拟 HTTPS 只发生在浏览器拦截层。 */
async function servePublic(route, name, target, responses) {
  assert.ok(['getShop', 'listProducts', 'getProduct'].includes(name))
  const headers = await route.request().allHeaders()
  assert.equal(headers['x-shop-code'], 'qihe')
  for (const key of ['authorization', 'x-age-pass', 'cookie', 'x-request-id']) assert.ok(!(key in headers))
  const response = await fetch(target, {
    headers: { 'X-Shop-Code': 'qihe' }, redirect: 'error', signal: AbortSignal.timeout(8000),
  })
  // 只记操作和结果码，便于比较真实受限商品与不存在商品的访问结果，不保留请求标识。
  responses.push([name, response.status])
  await route.fulfill({
    status: response.status, json: await response.json(),
    headers: { 'Access-Control-Allow-Origin': site.public },
  })
}

/** 单页面独立上下文和请求清单。故障注入器只接触已验证的目标，不存在对默认端口的放行分支。 */
async function openPage(browser, api, kind, assets, coverage, run) {
  const desktop = kind === 'operator'
  const context = await browser.newContext({
    viewport: desktop ? { width: 1344, height: 832 } : { width: 390, height: 844 },
    locale: 'zh-CN', isMobile: !desktop, hasTouch: !desktop, serviceWorkers: 'block',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const origin = site[kind]
  const calls = []
  const failures = []
  const network = {
    calls,
    publicResponses: [],
    count: name => calls.filter(op => op === name).length,
    intercept: undefined,
    // 用于模拟门店不可用，不改变前后端任何数据或登录状态。
    offline: false,
  }
  page.on('pageerror', () => failures.push('页面异常'))
  await context.routeWebSocket('**/*', socket => {
    failures.push('意外的双向连接')
    socket.close()
  })
  await context.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    try {
      const address = url.pathname + url.search
      if (url.origin === origin && req.method() === 'GET') {
        return await route.continue({ url: assets.origin + address })
      }
      assert.equal(url.origin, kind === 'public' ? exampleApi : localApi)
      const name = operation(req.method(), url)
      calls.push(name)
      const target = api.origin + address
      if (kind === 'public') return await servePublic(route, name, target, network.publicResponses)
      if (name === 'getShop' && network.offline) return await route.abort('internetdisconnected')
      if (await network.intercept?.(name, route, target)) return
      await route.continue({ url: target })
    } catch {
      failures.push('请求不合约或转发失败')
      await route.abort('failed').catch(() => {})
    }
  })

  try {
    if (coverage && kind !== 'public') await page.coverage.startJSCoverage({ resetOnNavigation: false })
    await page.goto(origin, { waitUntil: 'domcontentloaded' })
    await run(page, network, origin)
    if (coverage && kind !== 'public') coverage.record(kind, await page.coverage.stopJSCoverage(), assets.origin)
    assert.deepEqual(failures, [])
  } finally {
    await context.close()
  }
}

/** 同一次验收共享 Chromium 可执行进程，每次进入页面使用独立会话，退出关闭全部临时端口。 */
export async function withBrowser(build, coverage, run) {
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] })
  const servers = new Map()
  /** 按场景延迟启动目标应用，单独执行微信用例时不会打开 H5。 */
  async function usePage(api, kind, exercise) {
    if (!servers.has(kind)) servers.set(kind, await serveStatic(build[kind]))
    return openPage(browser, api, kind, servers.get(kind), coverage, exercise)
  }
  try {
    await run(usePage)
  } finally {
    await browser.close()
    for (const server of servers.values()) await server.close()
  }
}
