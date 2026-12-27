/** V8 测量只使用本轮编译的本机 H5 和运营台源码副本。普通构建、小程序和正式 H5 均不参与统计。 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'
import { TraceMap, decodedMappings } from '@jridgewell/trace-mapping'
import { admin, mobile, site } from '../support/paths.mjs'

const targets = ['buyer', 'operator']

/** 仅复制构建输入，跳过旧 dist、环境文件和缓存。用现有离线依赖，构建进程结束就断开目录链接。 */
function buildIn(parent, kind) {
  const shop = kind === 'buyer'
  const source = shop ? mobile : admin
  const work = join(parent, kind)
  mkdirSync(work)
  const inputs = shop
    ? ['src', 'config', 'scripts', 'project.config.json', 'babel.config.cjs']
    : ['src', 'public', 'index.html', 'vite.config.ts']
  for (const key of [...inputs, 'package.json', 'tsconfig.json', 'pnpm-workspace.yaml', '.npmrc']) {
    cpSync(join(source, key), join(work, key), { recursive: true, errorOnExist: true, force: false })
  }
  const link = join(work, 'node_modules')
  symlinkSync(join(source, 'node_modules'), link, 'junction')
  try {
    const require = createRequire(join(work, 'package.json'))
    const command = shop
      ? ['scripts/build.mjs', 'h5', 'local']
      : [join(dirname(require.resolve('vite/package.json')), 'bin/vite.js'), 'build']
    const child = spawnSync(process.execPath, command, {
      cwd: work, stdio: 'pipe', windowsHide: true, timeout: 180000,
      env: { ...process.env, STOREFRONT_COVERAGE: '1', ADMIN_COVERAGE: '1' },
    })
    assert.equal(child.status, 0)
    const directory = join(work, shop ? 'dist/h5' : 'dist')
    assert.ok(existsSync(join(directory, 'index.html')))
    return directory
  } finally {
    unlinkSync(link)
  }
}

/** 同一脚本从外向内覆盖执行标记，未进的内层块抵消外层命中。不同会话用并集，不叠加次数。 */
function mergeScript(visited, path, entry) {
  assert.equal(entry.source, readFileSync(path, 'utf8'))
  const current = new Uint8Array(entry.source.length)
  const ranges = entry.functions.flatMap(item => item.ranges)
  ranges.sort((a, b) => (b.endOffset - b.startOffset) - (a.endOffset - a.startOffset))
  for (const range of ranges) current.fill(range.count > 0 ? 1 : 0, range.startOffset, range.endOffset)
  const prior = visited.get(path)
  if (prior) {
    for (let i = 0; i < current.length; ++i) current[i] |= prior[i]
  }
  visited.set(path, current)
}

/** 逐段映射到源码行。未加载的懒加载块也计入分母，第三方、构建工具与无法映射的行不计。 */
function countLines(kind, directory, visited) {
  const results = new Map()
  const files = readdirSync(directory, { recursive: true }).filter(name => name.endsWith('.js.map'))
  const project = join(directory, kind === 'buyer' ? '../..' : '..', 'src')
  for (const name of files) {
    const path = join(directory, name.slice(0, -4))
    const script = readFileSync(path, 'utf8')
    const map = new TraceMap(readFileSync(path + '.map', 'utf8'))
    const offsets = [0]
    for (let i = 0; i < script.length; ++i) if (script[i] === '\n') offsets.push(i + 1)
    const sources = map.sources.map(source => {
      if (!source || /node_modules|\/webpack\//.test(source)) return
      const relative = source.match(/(?:^|\/)src\/(.+\.tsx?)$/)?.[1]
      if (!relative) return
      const local = resolve(project, relative)
      if (local.startsWith(project + sep) && existsSync(local)) return relative
    })
    const mask = visited.get(path)
    for (const [line, segments] of decodedMappings(map).entries()) {
      for (const [column, index, row] of segments) {
        const source = sources[index]
        if (!source || row === undefined) continue
        const key = source + ':' + row
        results.set(key, Boolean(results.get(key) || mask?.[offsets[line] + column]))
      }
    }
  }
  assert.ok(files.length && results.size && visited.size)
  const hit = [...results.values()].filter(Boolean).length
  console.log(kind, '可映射源码行', hit + '/' + results.size, (100 * hit / results.size).toFixed(2) + '%')
  return hit / results.size
}

/** 每次申请一个全新的临时目录，仅清理由本函数持有且已脱离依赖链接的这一份本机副本。 */
export async function measure(run) {
  const root = process.platform === 'win32' ? 'E:/LiteShop/run' : tmpdir()
  mkdirSync(root, { recursive: true })
  const base = realpathSync(root)
  const work = mkdtempSync(join(base, 'qihe-v8-'))
  try {
    const build = {}
    const scripts = {}
    for (const kind of targets) {
      console.log('临时构建', kind)
      build[kind] = buildIn(work, kind)
      scripts[kind] = new Map()
    }
    /** 按静态来源匹配自身脚本，拒绝不在临时产物目录的路径。检查脚本字节后才记录计数。 */
    function record(kind, entries, origin) {
      for (const entry of entries) {
        if (!entry.url || !URL.canParse(entry.url)) continue
        const url = new URL(entry.url)
        if (![origin, site[kind]].includes(url.origin) || !url.pathname.endsWith('.js')) continue
        const path = resolve(build[kind], '.' + url.pathname)
        assert.ok(path.startsWith(build[kind] + sep))
        mergeScript(scripts[kind], path, entry)
      }
    }
    await run(build, { record })
    // 两端分别验收，不能让一个工程的高命中率冲抵另一个工程的缺测。
    const ratios = targets.map(kind => countLines(kind, build[kind], scripts[kind]))
    assert.ok(ratios.every(ratio => ratio >= 0.70))
  } finally {
    assert.equal(dirname(realpathSync(work)), base)
    assert.equal(realpathSync(work), work)
    for (const kind of targets) assert.ok(!existsSync(join(work, kind, 'node_modules')))
    rmSync(work, { recursive: true, maxRetries: 2 })
  }
}
