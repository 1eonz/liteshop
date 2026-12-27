/** 串行执行 v2 业务验收。失败仅输出固定场景和自有代码位置，不保存浏览器轨迹、截图或响应。 */
import { existsSync, readdirSync } from 'node:fs'
import { output } from './support/paths.mjs'
import { withSandbox } from './support/sandbox.mjs'
import { withBrowser } from './support/browser.mjs'
import { fulfill, decline } from './wechat/fulfill.mjs'
import { recover } from './wechat/recover.mjs'
import { refresh, scene } from './wechat/refresh.mjs'
import { compileTemplates, drawer } from './wechat/templates.mjs'
import { retail, recall } from './buyer/retail.mjs'
import { scope } from './buyer/scope.mjs'
import { publicBrowse } from './buyer/public.mjs'

const cases = [
  ['wechat', '微信购买 49.80 元、取消重付、单次出库和收货核验', fulfill, true],
  ['decline', '微信拒绝授权后主动恢复和手填写入', decline, true],
  ['restart', '微信支付中断重开、重复通知和未决退款补查', recover, true],
  ['refresh', '四个原生 tab 下拉、重复手势、切页与断网停刷', refresh],
  ['scene', '商品码、受限详情、断网重试与经营资格自然到期', scene],
  ['retail', '三包裹混单、下单回执断开、签收投诉与隐私撤回', retail],
  ['recall', '运营台药品批次召回、停发、整单退款与库存核账', recall],
  ['scope', '四种类目组合、撤权关闭抽屉和药师离岗暂停交易', scope],
  ['public', '正式 H5 匿名浏览、受限商品码与交易直链收拢', publicBrowse],
]

/** 过滤调试日志与第三方堆栈，避免框架错误把登录口令或完整业务数据回显到终端。 */
function failed(error) {
  const frames = [...String(error?.stack).matchAll(/(?:tests[\\/]e2e[\\/]v2[\\/])([\w./\\-]+\.mjs:\d+:\d+)/g)]
  console.error('未通过', frames.slice(0, 6).map(item => item[1]).join(' ← '))
  process.exitCode = 1
}

/** 后续商业流程可新建本机浏览器用例。只接收仓库固定目录内的具名文件，不允许外部路径替换内置场景。 */
async function localCases(coverage) {
  const selected = coverage ? cases.filter(([id]) => ['retail', 'recall', 'scope'].includes(id)) : [...cases]
  const folder = new URL('./scenarios/', import.meta.url)
  if (!existsSync(folder)) return selected
  const used = new Set(cases.map(([id]) => id))
  const files = readdirSync(folder, { withFileTypes: true }).filter(entry => entry.name.endsWith('.browser.mjs'))
  for (const file of files.sort((a, b) => a.name.localeCompare(b.name))) {
    const id = file.name.slice(0, -'.browser.mjs'.length)
    if (!file.isFile() || !/^[a-z][a-z0-9-]*$/.test(id) || used.has(id)) throw new Error('扩展用例编号无效')
    const { title, run } = await import(new URL(file.name, folder))
    if (typeof title !== 'string' || !title.trim() || typeof run !== 'function') throw new Error('扩展用例缺少标题或入口')
    used.add(id)
    selected.push([id, title, run])
  }
  return selected
}

/** 指定编号时仅运行对应场景，错误编号直接失败。每例单独检查后台退出状态。 */
async function main() {
  const names = new Set(process.argv.slice(2))
  const templates = names.delete('--templates')
  const coverage = names.delete('--coverage')
  if (coverage && (templates || names.size)) throw new Error('测量模式须执行完整本机浏览器场景')
  const available = templates ? [
    ['drawer', '微信原生抽屉和系统返回解除滚动锁', drawer],
    ['scene', '撤权与断网时模板无受限商品和残留遮罩', scene],
  ] : await localCases(coverage)
  const selected = available.filter(([id]) => !names.size || names.has(id))
  if (!selected.length || names.size && names.size !== selected.length) throw new Error('用例选择无效')
  if (coverage) {
    const { measure } = await import('./checks/measure.mjs')
    return measure((build, recording) => execute(selected, build, false, recording))
  }
  await execute(selected, output, templates)
}

/** 普通包和临时测量包共用同一份断言，覆盖率工具只记录浏览器执行范围。 */
async function execute(selected, build, templates, recording) {
  const template = templates ? compileTemplates(build.mini) : undefined
  await withBrowser(build, recording, async usePage => {
    for (const [id, title, run, wechat = false] of selected) {
      console.log('执行', id, title)
      await withSandbox(wechat, api => run({
        api, build, template, open: (kind, scenario) => usePage(api, kind, scenario),
      }))
      console.log('通过', id)
    }
  })
  console.log('本机验收通过', selected.length)
}

process.on('unhandledRejection', failed)
process.on('uncaughtException', failed)
main().catch(failed)
