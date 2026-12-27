/** 只读检查独立 v2 源码的中文说明、依赖归属和控件边界，并校验本目录全部执行入口。 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { isBuiltin } from 'node:module'
import { readdirSync, readFileSync } from 'node:fs'
import { join, posix, relative } from 'node:path'
import ts from 'typescript'
import { mobile, admin, root, suite } from '../support/paths.mjs'

const chinese = /[\u3400-\u9fff]/
const issues = []
const ignore = new Set(['node_modules', 'dist', 'generated', 'coverage', 'test-results', 'playwright-report', '__pycache__'])

/** 递归时跳过第三方、构建产物与生成目录，不跟随链接进入其他工作区。 */
function* sources(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || ignore.has(entry.name)) continue
    const file = join(folder, entry.name)
    if (entry.isDirectory()) yield* sources(file)
    if (entry.isFile() && /\.(?:[cm]?[jt]sx?|css|less)$/.test(entry.name)) yield file
  }
}

/** 以静态导入的真实目标区分协议错误类型和有网络行为的服务对象。 */
function importRule(file, specifier, dependencies) {
  if (isBuiltin(specifier)) return
  if (!specifier.startsWith('.')) {
    const name = specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/')
    if (!dependencies.has(name)) return '未声明依赖 ' + name
    if (file.startsWith('src/') && name === 'axios' && !file.startsWith('src/services/http/')) return '请求绕过传输层'
    return
  }
  if (!file.startsWith('src/')) return
  const target = posix.join(posix.dirname(file), specifier)
  if (target.startsWith('../')) return '相对路径越出独立工程'
  if (file.startsWith('src/components/') && /^src\/(?:store|features|services|api\/client)(?:\/|$)/.test(target)
      && target !== 'src/services/http/protocol') return '基础控件依赖业务'
  if (!file.startsWith('src/services/') && /^src\/(?:api\/client|services\/http(?:\/index)?)$/.test(target)) {
    return '绕过领域服务'
  }
  if (file.startsWith('src/pages/') && target.startsWith('src/pages/') && file.split('/')[2] !== target.split('/')[2]) {
    return '页面之间直接导入'
  }
}

/** 只检查真实调用表达式。说明文字里出现微信接口和浏览器对象不构成平台泄漏。 */
function callRule(file, callee, mobileSource) {
  if (/^(test|it|describe)\.skip$/.test(callee)) return '测试跳过'
  if (!file.startsWith('src/')) return
  if (callee === 'fetch' || (callee === 'Taro.request' && file !== 'src/api/client.ts')) return '裸请求'
  if (mobileSource && !file.startsWith('src/platform/')
      && /^(wx\.|Taro\.(login|requestPayment|chooseAddress|openBusinessView)$|window\.|document\.)/.test(callee)) {
    return '宿主调用未隔离'
  }
}

/** 统计具名函数、类、方法与类型声明，兼容平台文件成对导出，禁止同一工程再造同名组件。 */
function inspectSource(project, path) {
  const { base, dependencies, names } = project
  const file = relative(base, path).replaceAll('\\', '/')
  const source = readFileSync(path, 'utf8').replace(/^\uFEFF/, '')
  const header = source.match(/^\s*(\/\*[\s\S]*?\*\/|\/\/[^\n]*)/)?.[1]
  if (!header || !chinese.test(header)) issues.push(file + ' 缺中文文件说明')
  if (/\.(?:css|less)$/.test(file)) return
  if (base === suite) execFileSync(process.execPath, ['--check', path], { windowsHide: true })
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
  assert.equal(tree.parseDiagnostics.length, 0)
  /** 单处故障只记文件位置和规则名，不输出业务文本与静态数据。 */
  function visit(node) {
    const line = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1
    const location = file + ':' + line + ' '
    let reason
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) && node.moduleSpecifier) {
      reason = importRule(file, node.moduleSpecifier.text, dependencies)
    }
    if (ts.isCallExpression(node)) reason = callRule(file, node.expression.getText(tree), base === mobile)
    if (node.kind === ts.SyntaxKind.AnyKeyword) reason = '显式 any'
    if (reason) issues.push(location + reason)
    const named = ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node)
      || ts.isTypeAliasDeclaration(node) || ts.isMethodDeclaration(node) || ts.isEnumDeclaration(node)
    if (named && node.name) {
      ++project.symbols
      // 共享包的类型断言按连续的一组说明同一个风险。只有测试中相邻的类型别名能沿用组首说明。
      const aliases = file.startsWith('tests/') && ts.isTypeAliasDeclaration(node) && ts.isSourceFile(node.parent)
      let current = node
      while (current) {
        const comments = ts.getLeadingCommentRanges(source, current.getFullStart()) ?? []
        if (comments.some(range => chinese.test(source.slice(range.pos, range.end)))) break
        const previous = aliases && tree.statements[tree.statements.indexOf(current) - 1]
        if (!previous || !ts.isTypeAliasDeclaration(previous)
            || /\n\s*\n/.test(source.slice(previous.end, current.getStart(tree)))) {
          issues.push(location + '缺中文职责')
          break
        }
        current = previous
      }
      const name = node.name.getText(tree)
      if (ts.isSourceFile(node.parent) && file.startsWith('src/') && /^(?:[A-Z]|use[A-Z])/.test(name)) {
        const counterpart = names.get(name)
        const samePlatformPair = counterpart && counterpart !== file && file.startsWith('src/platform/')
          && file.replace('.h5.', '.') === counterpart.replace('.h5.', '.')
        if (counterpart && !samePlatformPair) issues.push(location + '同名声明 ' + counterpart)
        names.set(name, file)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
}

/** 分工作区核对依赖表和代码，微信配对只在移动项目内比较，互不复用的端分别计数。 */
function review(base) {
  const pkg = JSON.parse(readFileSync(join(base, 'package.json'), 'utf8'))
  // Node 支持通过当前包的 exports 导入自身，消费者契约测试也必须从正式包名验证入口。
  const dependencies = new Set(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }))
  if (pkg.exports) dependencies.add(pkg.name)
  const project = { base, dependencies, symbols: 0, names: new Map() }
  const files = [...sources(base)]
  for (const path of files) inspectSource(project, path)
  assert.ok(files.length && project.symbols)
  console.log(pkg.name, '自有文件', files.length, '具名声明', project.symbols)
}

for (const base of [join(root, 'packages/shared-types/v2'), join(root, 'packages/shared-tokens/v2'), mobile, admin, suite]) {
  review(base)
}
execFileSync(process.env.QIHE_TEST_PYTHON || 'python', ['-B', join(suite, 'checks/review.py')], {
  stdio: 'inherit', windowsHide: true, env: { ...process.env, PYTHONUTF8: '1' },
})
if (issues.length) {
  console.error(issues.join('\n'))
  process.exitCode = 1
}
