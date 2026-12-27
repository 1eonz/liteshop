/** 以独立进程管理真实 API 和离线平台，所有路径、方法由 v2 生成的操作表解析。 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { API_BASE, routes } from '@liteshop/shared-types'
import { backend, suite, localApi } from './paths.mjs'

/** 限制进程启动、微信回调与清理耗时。计时器随任务结束释放，防止成功后仍阻塞退出。 */
export async function bounded(promise, timeoutMs = 15000) {
  let timer
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('验收等待超时')), timeoutMs)
    })])
  } finally {
    clearTimeout(timer)
  }
}

/** 按同一份契约核对浏览器和小程序发出的请求，拒绝未注册的路径和方法。 */
export function operation(method, url) {
  const match = Object.entries(routes).find(([, route]) => {
    const pattern = route.path.replace(/\{[^}]+\}/g, '[^/]+')
    return method === route.method && new RegExp('^' + API_BASE + pattern + '$').test(url.pathname)
  })
  assert.ok(match)
  return match[0]
}

/** 仅供测试获取种子引用、核实库中结果与模拟其他角色的状态变化。业务操作仍由目标应用发起。 */
function apiClient(origin, passwords) {
  let session
  /** 以操作名和单一资源引用发起请求，禁止跳转、替换来源或泄漏原文。 */
  async function request(name, { id, body, query, headers = {}, status = 200 } = {}) {
    const { path, method } = routes[name]
    if (path.includes('{')) assert.match(id, /^[\w-]+$/)
    const target = new URL(API_BASE + path.replace(/\{[^}]+\}/, id), origin)
    if (query) target.search = new URLSearchParams(query)
    const callback = name === 'wechatCallback'
    const response = await fetch(target, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: callback ? { 'Content-Type': 'application/json' } : {
        'X-Request-Id': randomUUID(), 'X-Shop-Code': 'qihe', 'Content-Type': 'application/json', ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    assert.equal(response.status, status)
    if (callback) return assert.equal(await response.text(), '')
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
    const result = await response.json()
    if (status === 200) assert.equal(result.code, 0)
    return result.data
  }

  /** 独立核账会话不从运营台窃取登录态，同一场景只申请一次。 */
  async function admin(name, options = {}) {
    if (!session) {
      const login = await request('adminLogin', { body: { username: 'operator', password: passwords.qihe } })
      assert.equal(login.role, 'ADMIN')
      session = 'Bearer ' + login.accessToken
    }
    return request(name, { ...options, headers: { Authorization: session } })
  }

  /** 对隐私货品先以另一个访客主动确认，返回商品码给测试，不向浏览器传递声明。 */
  async function product(department) {
    const headers = {}
    if (department === 'PRIVATE') {
      const gate = await request('confirmAge', { body: { confirmed: true } })
      headers['X-Age-Pass'] = gate.agePass
    }
    const catalog = await request('listProducts', { query: { department }, headers })
    const item = catalog.list.find(entry => entry.department === department)
    assert.match(item.id, /^[a-f0-9]{32}$/)
    return item
  }

  return { request, admin, product }
}

/** 启动当前用例的回环服务。每次新建隔离空间，退出只关闭本次进程，不删除数据库。 */
export async function withSandbox(wechat, run) {
  const passwords = { qihe: randomUUID(), songyu: randomUUID() }
  const child = spawn(process.env.QIHE_TEST_PYTHON || 'python', [
    '-B', '-u', join(suite, 'support/sandbox.py'), wechat ? 'wechat' : 'local',
  ], {
    cwd: backend, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    env: { ...process.env, PYTHONPATH: backend, PYTHONUTF8: '1' },
  })
  const ended = once(child, 'close')
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  /** 命令按场景顺序发送，每条只消费一行答复，管道提前结束不能按验收成功处理。 */
  async function control(action) {
    child.stdin.write(action + '\n')
    const result = await bounded(lines.next(), 45000)
    assert.ok(!result.done)
    return JSON.parse(result.value)
  }

  try {
    const port = await control(JSON.stringify(passwords))
    assert.ok(Number.isInteger(port) && port > 1024 && port <= 65535 && ![8110, 4180, 4181].includes(port))
    const origin = 'http://127.0.0.1:' + port
    assert.notEqual(origin, localApi)
    await run({ wechat, origin, passwords, control, ...apiClient(origin, passwords) })
  } finally {
    child.stdin.end()
    try {
      const [status] = await bounded(ended)
      assert.equal(status, 0)
    } finally {
      if (child.exitCode === null) child.kill()
    }
  }
}
