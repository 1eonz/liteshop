/** 驱动 Taro 微信编译产物的最小页面栈。运行源限于当前构建目录，不向小程序注入浏览器 DOM。 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { compileFunction, createContext, runInContext } from 'node:vm'
import { createDevice } from './device.mjs'

/** 宿主只能观察到异步渲染后的状态。超时按失败处理，不使用固定等待冒充收银台或页面已就绪。 */
export async function until(check, limitMs = 8000) {
  const end = Date.now() + limitMs
  while (Date.now() < end) {
    if (check()) return
    await delay(25)
  }
  throw new Error('微信宿主等待超时')
}

/** setData 的路径形如 root.cn[0].cl。只允许普通数据键，合并完成后在后续任务中回调。 */
function setData(patch, done) {
  for (const [path, value] of Object.entries(patch)) {
    const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean)
    assert.ok(parts.length && !parts.some(key => ['__proto__', 'prototype', 'constructor'].includes(key)))
    let cursor = this.data
    for (const [i, key] of parts.slice(0, -1).entries()) {
      cursor[key] ??= /^\d+$/.test(parts[i + 1]) ? [] : {}
      cursor = cursor[key]
    }
    cursor[parts.at(-1)] = value
  }
  if (done) setImmediate(done)
}

/** 仅解析产物中的相对模块。先缓存模块对象，再执行公共包，满足 webpack 循环依赖语义。 */
function loader(root, context) {
  const cache = new Map()
  /** 防止编译包使用宿主 Node 模块，缺失模块与路径越界立即失败。 */
  function load(path) {
    const file = resolve(path.endsWith('.js') ? path : path + '.js')
    assert.ok(file.startsWith(root + sep))
    if (cache.has(file)) return cache.get(file).exports
    const module = { exports: {} }
    cache.set(file, module)
    const script = compileFunction(readFileSync(file, 'utf8'), ['require', 'module', 'exports'], {
      parsingContext: context, filename: file,
    })
    script.call(module.exports, reference => {
      assert.ok(reference.startsWith('.'))
      return load(resolve(dirname(file), reference))
    }, module, module.exports)
    return module.exports
  }
  return load
}

/** 统计当前页面真正订阅的 30 秒经营复核定时器，显式触发一轮。其余定时保留实际节奏。 */
function timers() {
  const pulse = new Set()
  const active = new Set()
  /** 登记 JS 计时器，在用例退出时统一释放，避免前一设备污染后一设备。 */
  function interval(fn, ms, ...args) {
    if (ms === 30000) {
      const tick = () => fn(...args)
      pulse.add(tick)
      return tick
    }
    const token = setInterval(fn, ms, ...args)
    active.add(token)
    return token
  }
  /** 单次计时到点即移除记录，长时间等待的支付窗口在卸载时清理。 */
  function timeout(fn, ms, ...args) {
    const token = setTimeout(() => { active.delete(token); fn(...args) }, ms)
    active.add(token)
    return token
  }
  /** 兼容取消一次性与重复计时，也能取消已经由宿主接管的前台刷新。 */
  function cancel(token) {
    if (pulse.delete(token)) return
    active.delete(token)
    clearTimeout(token)
  }
  return {
    pulse,
    globals: { setInterval: interval, clearInterval: cancel, setTimeout: timeout, clearTimeout: cancel },
    close: () => active.forEach(cancel),
  }
}

/** 把 Taro 数据树展开为控件与文本。wx-page-meta 等最终模板属性由单独的腾讯编译检查覆盖。 */
function nodes(root) {
  const list = []
  /** 先收集子级文字，按钮上的多个文本节点按实际顺序拼接。 */
  function collect(node) {
    // base.wxml 将 st 原样写入 style。断网时保留草稿的隐藏子树既不能读取，也不能分发点击。
    if (!node || /(?:^|;)\s*display\s*:\s*none\s*(?:;|$)/i.test(node.st ?? '')) return ''
    const text = node.v ?? (node.cn ?? []).map(collect).join('')
    list.push({ node, text: String(text) })
    return text
  }
  collect(root)
  return list
}

/** 每次使用全新应用和 JS 上下文。页面可隐藏而不卸载，隐藏页不应继续进行周期查询。 */
export async function runMini(api, directory, scenario) {
  const config = JSON.parse(readFileSync(join(directory, 'app.json'), 'utf8'))
  const pages = new Map()
  const stack = []
  const clock = timers()
  let activePath
  let app
  const current = () => stack.at(-1)
  const { wx, state } = createDevice(api, async (event, listeners) => {
    app.onHide?.()
    current()?.onHide?.()
    // 官方组件跨前后台，隐藏和恢复不是同一轮 React 更新。确认原页面完成停刷，再发送返回事件。
    // 若立即连续派发，两次可见性更新会被合并，旧页面来不及重置且无法重新核对门店。
    await until(() => clock.pulse.size === 0)
    app.onShow?.(event)
    for (const listener of listeners) listener(event)
    current()?.onShow?.()
  })
  const context = createContext({
    App: entry => { app = entry }, getApp: () => app, Page: entry => pages.set(activePath, entry),
    Component: () => {}, Behavior: entry => entry, getCurrentPages: () => stack.slice(), wx, ...clock.globals,
  })
  const load = loader(directory, context)
  const tree = () => nodes(current().data.root)
  const content = () => tree().filter(item => item.node.v).map(item => item.text).join(' ')
  const has = text => content().includes(text)
  const see = text => until(() => has(text))
  const find = text => tree().find(item => item.node.cl?.includes('shop-button')
    && !item.node.cl.includes('shop-button--blocked') && item.text.includes(text))?.node

  /** 给真实的页面事件分发器派发目标 id。只等待一轮渲染，业务完成由调用方观察。 */
  async function emit(node, type = 'tap', detail = {}) {
    assert.ok(node)
    const target = { id: node.uid || node.sid, dataset: { sid: node.sid }, offsetLeft: 0, offsetTop: 0 }
    current().eh({ type, target, currentTarget: target, timeStamp: Date.now(), detail, touches: [], changedTouches: [] })
    await delay(45)
  }
  /** 按可用按钮文字点击，加载中或禁用的控件不应收到事件。 */
  async function tap(text) {
    await until(() => find(text))
    await emit(find(text))
  }
  /** 按已注册的真实页面构建实例，对同一路由的新打开也分配独立数据。 */
  async function visit(route, query = {}) {
    current()?.onHide?.()
    const template = pages.get(route)
    assert.ok(template)
    const page = {
      ...template, route, options: { ...query }, data: structuredClone(template.data ?? {}), setData,
      selectComponent: () => null, selectAllComponents: () => [],
    }
    stack.push(page)
    page.onLoad?.(query)
    await delay(35)
    page.onShow?.()
    page.onReady?.()
    return page
  }
  /** 仅在收到真实导航事件后进入下一页，拒绝把没有发生的跳转补成成功。 */
  async function enter(text) {
    const before = state.navigation.length
    await tap(text)
    await until(() => state.navigation.length > before)
    const event = state.navigation.at(-1)
    assert.ok(['push', 'redirect'].includes(event.kind))
    const url = new URL(event.url, 'https://example.org')
    if (event.kind === 'redirect') {
      current().onHide?.()
      stack.pop().onUnload?.()
    }
    return visit(url.pathname.slice(1), Object.fromEntries(url.searchParams))
  }
  /** 页面状态稳定后再检查没有多余查询，定时器仅允许属于当前前台页。 */
  async function idle() {
    await until(() => state.active === 0)
    await delay(120)
    await until(() => state.active === 0)
  }
  /** 执行一次周期复核；当前页负责接续请求，宿主不主动读取商品。 */
  async function pulse() {
    assert.equal(clock.pulse.size, 1)
    const start = state.calls.length
    ;[...clock.pulse][0]()
    await until(() => state.calls.length > start)
    await idle()
    assert.equal(state.calls[start], 'getShop')
  }
  try {
    assert.equal(runInContext('typeof AbortController', context), 'undefined')
    load(join(directory, 'app'))
    assert.ok(app)
    app.onLaunch?.(wx.getLaunchOptionsSync())
    app.onShow?.(wx.getLaunchOptionsSync())
    if (existsSync(join(directory, 'comp.js'))) load(join(directory, 'comp'))
    const routes = [...config.pages, ...config.subPackages.flatMap(pkg => pkg.pages.map(page => pkg.root + '/' + page))]
    for (activePath of routes) load(join(directory, activePath))
    assert.equal(pages.size, routes.length)
    assert.equal(config.tabBar.list.length, 4)
    // 新旧选择器由同一个微信能力提供，不应多申请定位权限，也不能遗漏选址声明。
    assert.deepEqual(config.requiredPrivateInfos, ['chooseAddress'])
    await scenario({ state, current, config, directory, visit, enter, tap, emit, has, see, find, content, tree, pulse, idle })
    assert.deepEqual(state.failures, [])
  } finally {
    current()?.onHide?.()
    while (stack.length) stack.pop().onUnload?.()
    app?.onHide?.()
    await delay(60)
    clock.close()
  }
}
