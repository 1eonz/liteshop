/** 用本机腾讯开发者工具的离线编译器生成真实 WXML 函数和 WXSS。所有输出只保留在本次进程内。 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createContext, runInContext } from 'node:vm'
import { runMini } from './runtime.mjs'

/** 必须显式提供 wcc-exec 目录，未安装时让本命令失败，不能把脚本验证记为模板验证。 */
export function compileTemplates(directory) {
  assert.ok(process.env.WCC_EXEC)
  const tool = resolve(process.env.WCC_EXEC)
  const files = readdirSync(directory, { recursive: true })
  const sources = ext => files.filter(file => file.endsWith(ext)).sort().map(file => './' + file.replaceAll('\\', '/'))
  const markup = [...sources('.wxml'), ...sources('.wxs')]
  const styles = sources('.wxss')
  assert.ok(markup.length && styles.length)
  /** 编译器仅操作本地产物，超时、非零退出或空输出均不能算通过。 */
  function compile(name, args) {
    const executable = process.platform === 'win32' ? name + '.exe' : name
    const result = execFileSync(join(tool, executable), args, {
      cwd: directory, windowsHide: true, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 30000,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    assert.ok(result.trim())
    return result
  }
  const template = compile('wcc', markup)
  const css = compile('wcsc', ['-pc', String(styles.length), ...styles])
  console.log('腾讯离线编译 wcc 输入', markup.length, 'wcsc 输入', styles.length,
    '选择器条件提示', (css.match(/Some selectors/g) ?? []).length)
  const space = createContext({ window: { __webview_engine_version__: 0.02 } })
  runInContext(template, space, { timeout: 5000 })
  /** 转为当前模板执行环境的普通对象，防止跨执行环境对象类型差异改变条件分支。 */
  function render(mini) {
    const page = mini.current()
    const build = space.$gwx('./' + page.route + '.wxml')
    space.data = JSON.stringify(page.data)
    const root = build(runInContext('JSON.parse(data)', space))
    assert.equal(root.tag, 'wx-page')
    const containers = []
    const metadata = []
    /** 普通文本按祖先可见性裁剪。原生浮层和 PageMeta 单独收集，即使祖先隐藏也必须验证清理。 */
    function visible(node, hidden = false) {
      if (node == null) return ''
      if (typeof node !== 'object') return hidden ? '' : String(node)
      const inaccessible = hidden || Boolean(node.attr?.hidden) || /display\s*:\s*none/.test(node.attr?.style ?? '')
      if (node.tag === 'wx-page-container') containers.push(node.attr)
      if (node.tag === 'wx-page-meta') metadata.push(node.attr)
      return (node.children ?? []).map(child => visible(child, inaccessible)).join(' ')
    }
    const text = visible(root)
    assert.ok(containers.length <= 1 && metadata.length <= 1)
    const locked = /overflow\s*:\s*hidden/.test(metadata[0]?.pageStyle ?? '')
    return { text, locked, sheet: containers[0] }
  }
  /** 断网、撤权及重新核对时，原商品、抽屉和背景滚动锁应同时消失。 */
  function check(mini, open, title) {
    const frame = render(mini)
    assert.equal(frame.text.includes(title), open)
    assert.equal(frame.locked, open)
    assert.equal(Boolean(frame.sheet), open)
    if (!open) assert.ok(!frame.text.includes('立即购买'))
  }
  return { check, render }
}

/** 对照最终模板找到真实 PageContainer 事件目标，逐次验证关闭按钮、系统返回和遮罩点击。 */
export async function drawer({ api, build, template }) {
  await runMini(api, build.mini, async mini => {
    await mini.visit(mini.config.pages[0])
    await mini.enter('云柔洁面巾')
    await mini.see('选择规格')
    assert.ok(!template.render(mini).locked)
    for (const event of ['close', 'beforeleave', 'clickoverlay']) {
      await mini.tap('选择规格')
      await mini.see('关闭')
      await mini.idle()
      const { sheet, locked } = template.render(mini)
      assert.ok(locked && sheet.show && sheet.overlay && sheet.position === 'bottom')
      if (event === 'close') await mini.tap('关闭')
      else {
        const id = sheet['data-sid'] ?? sheet.id
        assert.ok(id)
        const target = mini.tree().find(item => item.node.sid === id || item.node.uid === id)
        await mini.emit(target.node, event)
      }
      await mini.idle()
      const frame = template.render(mini)
      assert.ok(!frame.locked && !frame.sheet && !frame.text.includes('关闭'))
    }
  })
}
