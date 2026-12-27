# LiteShop v2 本机跨端验收

从 [run.mjs](run.mjs) 进入。各用例独立建库内命名空间，串行操作真实的 v2 API 和编译后的客户端。微信宿主、登录码、收银台、物流、确认收货及支付渠道由离线替身提供。本机结果不能证明微信真机、AppID 类目、商户到账或生产部署已验收。

## 运行前

1. 按[新版验证命令](../../../docs/verify-commands.md)准备 Node 22、pnpm 9、Python 3.12、共享契约与主题、移动端和运营台的独立冻结依赖。按[服务端说明](../../../backend/v2/README.md)准备本机 `LOCAL` 环境、PostgreSQL 和 Redis。不要启动第二个演示实例用于这些测试。
2. 普通测试读取移动端的 `dist/weapp`、`dist/h5`、`dist/release/weapp`、`dist/release/h5` 及运营台 `dist`。只使用下方的示例发布参数，切勿填写真实商户、域名或密钥。普通预览不要设置 `ADMIN_COVERAGE` 或 `STOREFRONT_COVERAGE`。
3. 本机使用 Playwright 对应版本的 Chromium，已安装时指定缓存目录即可。模板验证需要微信开发者工具的 `wcc-exec` 目录，内含 `wcc` 和 `wcsc`。没有该目录时单独记为未验证。

以下 PowerShell 示例从仓库根目录的新终端运行，示例软件路径按本机实际安装位置设置。所有构建均只写本地文件。

```powershell
# 沿用独立工具链，避免外层工作区和系统全局版本干扰。
$tools = 'E:\LiteShop\tools\node22-pnpm9\node_modules'
$env:Path = "$tools\node-win-x64\bin;$tools\.bin;$env:Path"
$env:npm_config_store_dir = 'E:\LiteShop\cache\pnpm'
$env:QIHE_TEST_PYTHON = 'E:\LiteShop\tools\python312\Scripts\python.exe'
$env:PLAYWRIGHT_BROWSERS_PATH = 'E:\LiteShop\tools\playwright'
$env:WCC_EXEC = 'E:\LiteShop\tools\WeChatDevTools-2.02.2612020\resources\app.asar.unpacked\node_modules\wcc-exec'

# 这里的微信、域名与商户只用于匹配离线替身，四个移动产物由各自脚本构建。
$env:STOREFRONT_API_ORIGIN = 'https://shop.example.org'
$env:STOREFRONT_SHOP_CODE = 'qihe'
$env:STOREFRONT_APP_ID = 'wx0000000000000000'
$env:STOREFRONT_MERCHANT_ID = '1000000001'
Push-Location -LiteralPath 'packages/mobile-app/storefront'
try {
  foreach ($task in @('build:weapp', 'build:weapp:release', 'build:h5', 'build:h5:release')) {
    pnpm run $task
    if ($LASTEXITCODE -ne 0) { throw "构建失败 $task" }
  }
} finally { Pop-Location }
pnpm --dir packages/admin-app/v2 run build
if ($LASTEXITCODE -ne 0) { throw '运营台构建失败' }

# 以下命令全部在独立验收目录执行。离线缓存不足时先补齐锁定的依赖和 Chromium。
Set-Location -LiteralPath 'tests/e2e/v2'
pnpm install --frozen-lockfile --offline --ignore-scripts
if ($LASTEXITCODE -ne 0) { throw '安装验收依赖失败' }
foreach ($task in @('check', 'test', 'test:templates', 'test:coverage')) {
  pnpm run $task
  if ($LASTEXITCODE -ne 0) { throw "验收失败 $task" }
}
```

## 场景与判据

用 `pnpm test wechat restart` 或 `pnpm test retail recall scope public` 选取场景，不带编号即跑全集。未知编号直接失败。控制台只给出场景名与自有测试文件位置。定位时核查对应操作、端口与结果码，禁止打印请求体、凭证、地址或支付参数。

| 编号 | 核对内容 |
| --- | --- |
| `wechat` | 微信编译包下单 49.80 元，第一次取消支付、原单重付、运营台发货、买家取消一次收货再确认。核对一次登录交换、一次预支付、一次出库 |
| `decline` | 拒绝微信登录和选址后，主动恢复并保留手填地址，只产生一个未付款订单 |
| `restart` | 已拉起收银台时独立进程退出，重复回调仍只入账一次。重开查原单，退款回复丢失后补查，无重复退款 |
| `refresh`、`scene` | 实际编译包四个 tab 下拉、迟到响应、隐藏页停刷、断网重试、商品码冲突和许可自然到期 |
| `retail` | 日常、私密、非处方药各一件，分组运费 6、8、10 元，共付 192.40 元。独立确认、下单丢包重试、三包签收、投诉答复和退出专区隐藏历史 |
| `recall` | 运营台召回预占药品批次，隐藏地址、拒绝发货，整单原路退款后释放预占，在库不减 |
| `scope` | 操作运营台经营开关，核对四种组合、药师离岗禁买、撤权关闭抽屉。快进浏览器时间触发真实定期复核 |
| `public` | 示例发布 H5 仅浏览固定店铺公开商品。真实私密引用与未知引用均返回 404，冲突引用不发商品查询，交易直链引导至小程序 |

- `pnpm check` 做 Node 语法、前端静态导入、中文文件头、具名声明、控件与平台边界和 Python 分层检查。类型断言测试允许相邻别名共享组首说明。静态检查无法证明注释内容正确，仍需逐项评审。Python 可另跑 `python -m ruff check --no-cache checks/review.py support/sandbox.py` 与 `python -m ruff format --check --no-cache checks/review.py support/sandbox.py`。
- `pnpm test:templates` 调腾讯离线编译器，使用实际 WXML 函数核对规格抽屉、遮罩和滚动锁。编译器提示单独报告，未在微信开发者工具图形界面或真机验证。
- `pnpm test:coverage` 在 Windows 的 `E:/LiteShop/run` 或其他系统临时目录新建随机子目录，只复制构建输入，临时链接既有依赖。重新编译本机 H5 和运营台，运行 `retail`、`recall`、`scope` 和所有新增浏览器场景。退出清理本次目录，不覆写普通产物。按 V8 执行范围与同批隐藏映射统计 TS、TSX 可映射行，两端各须达到 70%。未载入的映射块计入分母。这个指标不涵盖微信、公开 H5、分支和设备行为。
- 浏览器在代表性画面做 axe WCAG 2.1 A/AA 自动检查、窄屏溢出与敏感信息留存检查。读屏、对比度及实际触控仍需人工核对。

## 隔离与扩展

[本机服务](support/sandbox.py)仅复用 v2 的 `new_sandbox()`。每次新建 `qihe_v2_test` 内独立 schema 和 Redis 前缀，关闭服务后保留测试数据，重复验收会增加本机空间占用。两店运营口令由父进程随机生成，通过进程管道传递。[浏览器](support/browser.mjs)及[微信替身](wechat/device.mjs)把允许的请求转给本次随机回环端口，禁止连接真实商户。正式 H5 请求额外核对无身份头、声明、Cookie 或写操作。测试不写截图、浏览器轨迹或原始响应。

后续本机 H5 或运营台场景可在 `scenarios/` 新建 `<编号>.browser.mjs`，编号以小写字母开头，仅含小写字母、数字或连字符。导出固定中文 `title` 和具名异步函数 `run({ api, open, build })`，调用 `open('buyer', ...)` 或 `open('operator', ...)` 驱动浏览器。模块顶层只能声明用例，业务与测试数据必须放在函数内。新增文件按编号排序，自动进入普通全集和覆盖率全集，也可通过编号单跑。不得覆盖内置场景或在代码中设置真实域名、凭据。
