/** 本机与 CI 共用入口。默认 quick 不连接数据库；full 另写构建目录并在本机测试库创建隔离空间。 */
import { spawnSync } from 'node:child_process'
import { join, relative } from 'node:path'
import { admin, backend, exampleApi, mobile, root, suite } from './support/paths.mjs'

// 只给子进程设置离线构建参数，避免将调用终端的门店清单或覆盖率开关带入本轮产物。
const python = process.env.QIHE_TEST_PYTHON || 'python'
const env = {
  ...process.env,
  QIHE_TEST_PYTHON: python,
  PYTHONUTF8: '1',
  ADMIN_API_ORIGIN: 'https://api.example.com',
  STOREFRONT_API_ORIGIN: exampleApi,
  STOREFRONT_SHOP_CODE: 'qihe',
  STOREFRONT_APP_ID: 'wx0000000000000000',
  STOREFRONT_MERCHANT_ID: '1000000001',
}
for (const key of ['STOREFRONT_SHOPS', 'STOREFRONT_COVERAGE', 'ADMIN_COVERAGE']) delete env[key]

/** 在所属工程串行执行固定任务。首个失败立即终止，保留子进程退出码，不输出环境变量。 */
function run(cwd, executable, args) {
  console.log('检查', relative(root, cwd), args.join(' '))
  const result = spawnSync(executable, args, { cwd, env, stdio: 'inherit', windowsHide: true })
  if (result.status === 0) return
  console.error('检查失败', result.error?.code ?? result.signal ?? result.status)
  process.exit(result.status || 1)
}

/** Windows 的 pnpm.cmd 需通过命令解释器启动。脚本名只来自下方常量，不把用户输入交给 shell。 */
function checks(cwd, tasks) {
  for (const task of tasks) {
    if (process.platform === 'win32') run(cwd, 'cmd.exe', ['/d', '/c', 'pnpm.cmd', 'run', task])
    else run(cwd, 'pnpm', ['run', task])
  }
}

/** 共享包 test 已包含只读生成校验和类型检查，先查生成物再验证消费者，不调用会重写文件的 generate。 */
function quick() {
  for (const name of ['shared-types', 'shared-tokens']) checks(join(root, 'packages', name, 'v2'), ['test'])
  checks(suite, ['check'])
  run(backend, python, ['-m', 'ruff', 'check', '.'])
  run(backend, python, ['-m', 'ruff', 'format', '--check', '.'])
  run(backend, python, ['-m', 'mypy', '.'])
  for (const app of [admin, mobile]) checks(app, ['typecheck', 'lint', 'test'])
}

/** 依赖本机隔离数据库、缓存和 Chromium。先构建常规包再生成示例包，避免 dist 清理覆盖上一产物。 */
function integration() {
  run(backend, python, ['-m', 'pytest', '-q', '--cov=qihe', '--tb=short', '--show-capture=no'])
  checks(admin, ['build', 'build:release'])
  checks(mobile, ['build:weapp', 'inspect:weapp', 'build:h5', 'build:weapp:release', 'build:h5:release'])
  checks(suite, ['test'])
  run(suite, process.execPath, ['wechat/retail.mjs'])
  // 腾讯模板编译依赖本机开发者工具，未安装时明确区分它与微信离线脚本验收。
  if (env.WCC_EXEC) checks(suite, ['test:templates'])
  else console.log('未配置 WCC_EXEC，微信模板专项另验')
}

const mode = process.argv[2] ?? 'quick'
if (process.argv.length > 3 || !['quick', 'full'].includes(mode)) {
  console.error('用法 node tests/e2e/v2/quality.mjs [quick|full]')
  process.exit(2)
}
quick()
if (mode === 'full') integration()
console.log('独立 v2 检查通过', mode)
