# 验证命令

新版从仓库根目录进入相应独立工程，各步骤检查退出码。按[计划进度](../plans/INDEX.md#独立-v2-计划进度)查看每个版本的验证记录。存量命令保留下文，不能替代新版验收。

## 独立 v2 快速检查与完整验证

在仓库根目录使用 Node 22、pnpm 9 和 Python 3.12，先按下方各端说明准备独立依赖。[统一入口](../tests/e2e/v2/quality.mjs)复用子工程脚本，不安装依赖或启动容器。设置 `QIHE_TEST_PYTHON` 可指定 v2 解释器，否则使用当前环境的 `python`。

| 命令 | 范围 |
|---|---|
| `node tests/e2e/v2/quality.mjs quick` | 共享类型与主题、声明与分层、Ruff 检查及格式、mypy、两个客户端的类型、Lint 和单测。无需数据库 |
| `node tests/e2e/v2/quality.mjs full` | 包含 quick。另跑后端测试、运营台和移动端本机及示例构建、微信包检查、跨端和微信专项。需按[新版 API 与本地交易](#新版-api-与本地交易)启动本地隔离依赖并按[新版跨端验收](#新版跨端验收)准备 Chromium。会重建各端产物，在测试库创建独立空间 |

任一步失败即停止，修复后从入口重新执行。完整检查仅在配置 `WCC_EXEC` 时另跑微信模板专项。浏览器源码覆盖率和微信真机分别验证。托管环境见[独立 v2 工作流](../.github/workflows/v2-checks.yml)。

## 微信小程序首发验证

使用 Node 22.22.0、pnpm 9.15.0。先核验独立契约、主题，再运行 [移动商城](../packages/mobile-app/storefront/README.md)。分别在独立目录下运行，勿在旧工作区根目录更新依赖锁。

```powershell
# 两个共享包均先只读检查，再生成和编译，避免构建掩盖过期的提交产物。
foreach ($package in @('packages/shared-types/v2', 'packages/shared-tokens/v2')) {
  Push-Location -LiteralPath $package
  try {
    pnpm install --frozen-lockfile --ignore-scripts
    if ($LASTEXITCODE -ne 0) { throw "安装失败 $package" }
    foreach ($step in @('check', 'test', 'build')) {
      pnpm run $step
      if ($LASTEXITCODE -ne 0) { throw "验证失败 $package $step" }
    }
  } finally {
    Pop-Location
  }
}

# 微信构建、主包与分包检查独立记数，H5 构建为本机浏览器验收提供静态站点。
Push-Location -LiteralPath 'packages/mobile-app/storefront'
try {
  pnpm install --frozen-lockfile
  if ($LASTEXITCODE -ne 0) { throw '移动端依赖安装失败' }
  foreach ($step in @('typecheck', 'lint', 'test', 'test:coverage', 'build:weapp', 'inspect:weapp', 'build:h5')) {
    pnpm run $step
    if ($LASTEXITCODE -ne 0) { throw "移动端验证失败 $step" }
  }
} finally {
  Pop-Location
}
```

微信开发者工具导入 `packages/mobile-app/storefront/dist/weapp`，H5 使用 `dist/h5`。本地构建的游客 AppID 不具备真实微信授权或付款能力。`127.0.0.1` 仅供本机，不能作为真机服务域名。真实联调需另行提供已配置的测试 AppID 和合法 HTTPS 域名。

本地微信包将 `urlCheck` 保持为 `true`。只在电脑上的开发者工具使用本机游客调试环境，按工具支持的本地调试方式核对回环请求能否到达 `8110`。不要把回环地址登记成商户域名，不改动正式工程的域名及证书检查。查看 [本机试用](交接文档-当前阶段.md#本机试用) 可通过 H5 单独核对同一批商品、订单和运费。

- **规格抽屉**　微信 [page-container](https://developers.weixin.qq.com/miniprogram/dev/component/page-container.html) 从基础库 2.16.0 起支持，[page-meta](https://developers.weixin.qq.com/miniprogram/dev/component/page-meta.html) 从 2.9.0 起支持，后者需在页面首节点。选定基础库版本时还要核对整套运行时要求。真机打开抽屉，滚动内部内容、点遮罩、系统返回、切到后台再恢复，确认只关一层、背景滚动恢复且无自动加购。
- **微信选址**　检查本机与示例微信包编译后的 `app.json`，`requiredPrivateInfos` 应为 `["chooseAddress"]`。按[联调准备](部署发布规范.md#新版微信联调准备)核实实际 AppID 的接口权限和隐私指引。先手填部分内容，拒绝微信地址或取消，原稿应保留且可继续。主动选址后核对街道只出现一次、门牌未丢失，仍可修改。退出或切店后，旧回调不能回填收件资料。只记步骤和结果，禁止保留真实地址、号码或原始回包。
- **商品码**　打开 `browse/product/index` 并使用本店商品返回的 `id` 作为参数。测试小程序码时仅将 32 位十六进制引用放入 `scene`。分别验证两参数冲突、未知引用、未确认专区和撤回后再次进入。不得向链接添加个人资料、会话或商品明细。
- **多店与素材**　按[门店和图片](部署发布规范.md#发布前核对门店与图片)构建，通过「我的」切店。分别取消、确认、断网后重试，验证原店未提交的选择与搜索不出现在新店，原订单仍可回原店查。选中日常护理后点具体分组，只有有效分组可见。模拟旧包缺图时仍能翻页，越权记录不能暴露商品或统计。微信客服使用原生入口，核对无主动卡片、打开失败有可用的门店联系方式。
- **改价和退回**　买家停在待付款原单。店长调低其中一行价格，再以旧画面点击支付。确认未拉起收银台，核对新金额和运费后主动继续。交运后申请整退需明确确认全部包裹，取消时无写入。仓配实收后资金应仍为已支付。模拟退款回执断开，确认先显示退款中，原号补查后才显示退款金额。发货或签收历史应保留。
- **覆盖率**　`test:coverage` 只统计 Node 测试实际加载的模块。评估 H5 页面交互时，另按 [移动端验证说明](../packages/mobile-app/storefront/README.md#验证) 以同一次浏览器脚本与映射统计，验证后恢复普通构建。微信构建、H5 交互、真机分别记录。
- **体积**　记录 `inspect:weapp` 的主包、分包、总量和重复文件。H5 首屏需要新开浏览器上下文，从首个导航到公开商品加载完毕，按资源记录取得实际请求的全部去重 JS 资源。对各脚本分别 gzip 后相加，包含动态加载脚本。此值与入口 HTML 直接引用的两个脚本大小、Webpack 的原始文件体积分别报告。

| 环节 | 验证方法与需要保留的证据 |
|---|---|
| 静态与构建 | 读取脚本，依次确认类型、Lint、单测和 `weapp` 构建的退出码。记录主包、各分包、重复依赖和全包大小。检查 Web 专属模块与密钥未进入微信产物 |
| 开发者工具 | 导入 `weapp` 产物，开启合法域名与证书校验。验证扫码路由、原生导航、分包加载、授权拒绝、过期素材和旧版回退 |
| 端内与真机 | 在不启动 H5 服务的条件下按 [M01–M08](PRD-v1.3.md#473-验收场景) 逐项验证，叠加适用的 [C01–C12](PRD-v1.3.md#46-成人用品医疗器械与药品零售)。列出系统、微信、基础库、包版本、网络、操作、预期与实际结果 |
| 支付与履约 | 本地模拟覆盖取消、重复回调、晚到账、退款与发货重传。获准的商户联调单列证据，对照微信与服务端记录查单、收货和对账。模拟、编译、支付弹窗均不能证明真实收款 |
| 可选 H5 | 用示例 HTTPS 地址构建发布模式，在浏览器拦截网络并用本机接口提供公开读数。逐项检查首页、分类、失效商品码、私密商品引用、购物车、我的和本人订单入口。无声明、切店、登录或交易写入。另验开发包的完整模拟购物流程 |

验证记录只留脱敏证据。以上流程不包含上传、提审、发布或生产支付。

## 新版运营台

先完成新版共享包的只读检查与构建。操作入口和维护边界见 [运营台说明](../packages/admin-app/v2/README.md)。在仓库根目录执行下列步骤，使用上文的 Node 与 pnpm。后台有自己的工作区和锁文件。默认构建只访问本机。示例发布模式需独立指定 HTTPS 服务来源。开发服务器、静态预览和临时验收脚本不能同时占用同一端口。

```powershell
# 当前电脑的运营台使用 E 盘缓存。临时选择该目录，结束后恢复调用方的 pnpm 选项。
$previousStore = $env:npm_config_store_dir
Push-Location -LiteralPath 'packages/admin-app/v2'
try {
  if (Test-Path -LiteralPath 'E:\LiteShop\cache\pnpm' -PathType Container) {
    $env:npm_config_store_dir = 'E:\LiteShop\cache\pnpm'
  }
  pnpm install --frozen-lockfile
  if ($LASTEXITCODE -ne 0) { throw '运营台依赖安装失败' }
  foreach ($step in @('typecheck', 'lint', 'test', 'build')) {
    pnpm run $step
    if ($LASTEXITCODE -ne 0) { throw "运营台验证失败 $step" }
  }
} finally {
  $env:npm_config_store_dir = $previousStore
  Pop-Location
}
```

- 要核对运营端单测覆盖率，从 `packages/admin-app/v2` 执行 `node --experimental-strip-types --test --experimental-test-coverage "--test-coverage-include=src/**/*.ts" "tests/*.test.ts"`。只反映单测载入的 TS，未计入 TSX 页面、未载入模块和浏览器交互。整站回归另看[跨端覆盖率](#新版跨端验收)。
- 先启动[本机 API](#新版-api-与本地交易)。从仓库根执行 `python -m http.server 4181 --bind 127.0.0.1 --directory packages/admin-app/v2/dist`，在同一台电脑的浏览器访问 `http://127.0.0.1:4181/`。只提供 `dist`，不能把源码目录或环境文件暴露成静态下载。
- 按 [开店核验](v2开店与商用核验.md) 和[原运营台任务](../plans/plan-40.md#运营台的验收任务)逐项核对。记录真实请求次数、订单和库存前后变化。遇到业务拒绝时核对预期状态码、用户可见反馈与恢复入口。无障碍检查覆盖登录、十个工作区、切店与嵌套确认弹窗。进入子对话框后按一次 Esc 应只返回上一层，提交中不得关闭。窄屏要能找到各个导航与表格末列。
- 可在临时本机构建时给子进程设置 `ADMIN_COVERAGE=1`，对同一次构建的 JS 和隐藏映射文件做 V8 覆盖率测量。正常启动不需要该变量。验收后用未设置该变量的新终端重建，检查普通输出没有 `.map`。不得把带源码的测量包作为常规预览或发布产物。

### 运营台示例发布构建

先构建本机包，再单独构建示例发布包。后者仅在本地检查文件，不访问示例站点。`pnpm build` 重建 `dist` 时会清理子目录。`pnpm build:release` 写入 `dist/release`，部署材料仅取该子目录内容并按站点根目录提供。不要上传整个 `dist`。

```powershell
# 仅在子作用域内临时注入公开示例来源，结束后还原。与本机接口及真实商户保持隔离。
& {
  $previousOrigin = $env:ADMIN_API_ORIGIN
  Push-Location -LiteralPath 'packages/admin-app/v2'
  try {
    $env:ADMIN_API_ORIGIN = 'https://api.example.com'
    pnpm run build:release
    if ($LASTEXITCODE -ne 0) { throw '请检查正式服务来源与构建日志' }
  } finally {
    $env:ADMIN_API_ORIGIN = $previousOrigin
    Pop-Location
  }
}
```

- 缺少来源、带路径、回环或非 HTTPS 时应终止发布构建。核对输出只使用指定来源，不应出现本机店铺快捷入口、登录口令、源码映射或默认回环接口。
- 逐岗验证权限。店主、店长、商品、复核、仓配、客服、财务分别应见 10、8、1、1、3、2、3 个工作区。同样能看商品的两种专岗应分别只能编辑或复核。手动切到无权页面不能请求该域数据。
- 核对资金标准行时用临时数据。更换文件或粘贴新内容后重新确认。合法整日数据的体积与页数见[网关说明](部署发布规范.md#分店对账的请求大小)。

## 新版 API 与本地交易

先按 [环境清单](环境准备清单.md#新版本机环境) 在当前 PowerShell 选择解释器。下列步骤将迁移和测试限制在 `qihe_v2_test` 的独立空间。只需本机 `LOCAL` 配置及已有 PostgreSQL 16 和 Redis 7 镜像。持久演示库单独管理，`prepare` 会升级该库并导入样例，已有数据时先[备份和复核](数据库迁移规范.md#独立-v2-迁移)。已有卷但遗失 `.env` 时应恢复对应配置。终端不要显示环境文件内容。

```powershell
# 从根目录进入新工程。先核对依赖，已有本机配置保留。首次运行或本机依赖停用时才需要启动容器。
Push-Location -LiteralPath 'backend/v2'
try {
  $python = (Get-Command python -CommandType Application | Select-Object -First 1).Source
  uv pip check --python $python
  if ($LASTEXITCODE -ne 0) { throw '请先核对新版 Python 环境' }
  & $python -m tools.local init
  if ($LASTEXITCODE -ne 0) { throw '初始化失败' }
  # 防止当前终端的同名变量覆盖本机文件。已运行且健康的容器可跳过启动步骤。
  if ($env:QIHE_DB_PASSWORD -or $env:QIHE_REDIS_PASSWORD) { throw '请在未注入容器口令的新终端启动依赖' }
  docker compose -p qihe-v2 -f compose.yaml --env-file .env up -d --wait --pull never
  if ($LASTEXITCODE -ne 0) { throw '请检查本机镜像、端口和两个容器的健康状态' }

  # 先检查自有代码格式和类型，再在专库验证迁移和业务流程。
  & $python -m ruff check .
  if ($LASTEXITCODE -ne 0) { throw 'Ruff 检查失败' }
  & $python -m ruff format . --check
  if ($LASTEXITCODE -ne 0) { throw '格式检查失败' }
  & $python -m mypy .
  if ($LASTEXITCODE -ne 0) { throw '类型检查失败' }

  # 传入本次测试空间，避免直接执行 alembic check 时读到另一个版本的持久演示库。
  $OutputEncodingBefore = $OutputEncoding
  try {
    $OutputEncoding = [System.Text.UTF8Encoding]::new()
    @'
"""只在本次新建的空白测试空间验证迁移和模型，保留原演示库版本。"""
import asyncio

from alembic import command
from alembic.config import Config
from tools.testing import new_sandbox

# 首次分配时已经迁至最新版本。复用同一份隔离配置，再跑一次确认没有待执行的结构更新。
settings = asyncio.run(new_sandbox(with_samples=False))
if not settings.test_schema or settings.mode != "LOCAL":
    raise RuntimeError("没有取得本机隔离空间")
config = Config("alembic.ini")
config.attributes["settings"] = settings
command.upgrade(config, "head")
command.current(config)
command.check(config)
'@ | & $python -X utf8 -
    if ($LASTEXITCODE -ne 0) { throw '测试空间迁移或模型核对失败' }
  } finally {
    $OutputEncoding = $OutputEncodingBefore
  }

  # 真实数据库在新版测试库中分配独立 schema。微信协议测试在内存中拦截请求。
  & $python -m pytest -v --cov=qihe --cov-report=term-missing
  if ($LASTEXITCODE -ne 0) { throw '接口、业务或微信协议测试失败' }
} finally {
  Pop-Location
}
```

从 `backend/v2` 执行 `python -m tools.local sandbox` 可单独启动临时验收环境。`python -m tools.local serve` 使用持久演示数据，两者都只占用本机 `8110` 端口，不能同时启动。本机 [健康检查](http://127.0.0.1:8110/health) 应返回 `{"status":"ok"}`，[就绪检查](http://127.0.0.1:8110/ready) 应返回 `{"status":"ready"}`。两个入口都只核对当前服务和本机依赖，不能证明渠道已经可用。浏览器验收不得指向旧版、演示数据或生产。

### 从空店复核经营与退款

仅需复现时，优先在已启动容器且 `LOCAL` 配置就绪的 `backend/v2` 运行下列测试。每例在新版测试库申请独立空间，无须先对已有演示店执行 `prepare`。空店建立、两次历史升级、建品、资金与库存操作均在测试空间进行。普通试用与受控开店的区别见[服务端说明](../backend/v2/README.md)。

```powershell
# 在 backend/v2 分别复核数据升级、开店分权和审核建品，再测试计价、验收及核账。
python -X utf8 -m pytest -q tests/test_order_migration.py tests/test_staff.py tests/test_merchandise.py --show-capture=no --tb=short
if ($LASTEXITCODE -ne 0) { throw '升级、分权或建品验证失败' }
python -X utf8 -m pytest -q tests/test_freight.py tests/test_return_inspections.py tests/test_books.py tests/test_trade_integrity.py --show-capture=no --tb=short
if ($LASTEXITCODE -ne 0) { throw '计价、库存或原单核对失败' }
```

确认新店不带商品和演示材料，核对未授权员工的页面和请求范围。对出库后整退的订单，将同一批次中已开封的件数单独登记，验收后核对隔离和复入件数。退款前后再读库存和日账，重复提交不应导致新出库、退款或库存变化。结果示例见 [Plan 41](../plans/plan-41.md#订单库存和日账)。

### 单机备份与回退验证

先在 `backend/v2` 使用已有开发配置。以下命令不会初始化新的部署实例或联络微信。用例仅使用合成配置、隔离临时目录及回环接收器。

```powershell
# 先查本机配置，再分别核对微信参数与来源、错误接收和恢复脚本的失败处理。
python -X utf8 -m tools.release preflight --host
if ($LASTEXITCODE -ne 0) { throw '本机配置核对失败' }
python -X utf8 -m pytest -q tests/test_release_profile.py tests/test_incidents.py tests/test_rollout.py --show-capture=no --tb=short
if ($LASTEXITCODE -ne 0) { throw '配置、事件或恢复验证失败' }
```

实际容器演练按[从空白实例开始](../backend/v2/ops/README.md#从空白实例开始)运行，选择尚未使用的实例名与端口。`start` 与 `rollback` 可能中断该实例写入，操作前核对目标和维护窗口。`seed` 和 `tests.release_sample` 只用于新的演练实例。确认初次自动备份、手工归档、独立库恢复，换版和回退前后核对原单、收件资料可见范围、占用和实际镜像。`stop` 保留卷和镜像。预期见[单机验收记录](../plans/plan-41.md#单机镜像与隔离恢复)。

### 查看测试库占用

每次集成测试用 [new_sandbox](../backend/v2/tools/testing.py) 分配新的 schema 与缓存前缀。`pytest` 一轮会创建多个 schema。数据保留方便比对，多次运行会占用 Docker 磁盘。无需反复跑全套来启动日常预览。以下命令从根目录只读查询新版测试库大小，不读取业务行，不改变演示数据和历史测试。需已启动新版容器并至少分配过一次测试环境。

```powershell
# 只输出数据库名称和占用量。未找到新版实例时先检查项目名和容器状态。
docker compose -f backend/v2/compose.yaml -p qihe-v2 --env-file backend/v2/.env exec -T postgres psql -U qihe_v2 -d qihe_v2_test -Atc 'SELECT current_database(), pg_size_pretty(pg_database_size(current_database()));'
if ($LASTEXITCODE -ne 0) { throw '未能读取新版测试库大小' }
```

### 数据量与分页

可选执行 [本机读取基准](../backend/v2/tools/benchmark.py)。从 `backend/v2` 运行，依赖已启动的[本机 PostgreSQL 和 Redis](#新版-api-与本地交易)，无需升级持久演示库。每次创建新的测试 schema，生成 1,000 件商品、2,000 个规格、5,000 笔订单及工单。合成的历史记录只用于读取验证，不用于核对账目。保留测试空间，重复执行会增加本机磁盘占用。

`python -m tools.benchmark` 先经真实报价、模拟付款和售后入口生成样单，再填充读取样本。脚本检查状态码、列表页长及汇总口径。每项预热两次，再取七次中位数。该命令使用进程内 ASGI，计时包含数据库和业务处理，不含真实套接字、浏览器或微信网络。与 [回环 HTTP 结果](../plans/plan-40.md#服务端二轮专项复验) 分开比较。

## 新版跨端验收

[验收工程](../tests/e2e/v2/README.md) 使用独立锁文件，命令在仓库根目录执行。上文的共享包、运营台、本机移动双包与本机 API 依赖应已准备完毕。Docker Desktop 保持运行。下列请求都转发给本轮新建的回环测试实例。无需启动 `serve`，不会沿用演示账号口令。每个场景留存一个隔离的测试 schema，反复执行前注意[磁盘占用](#查看测试库占用)。

```powershell
# 仅在当前 PowerShell 会话使用示例公开构建参数和本机编译器。不要传入真实商户或 AppID。
$env:STOREFRONT_API_ORIGIN = 'https://shop.example.org'
$env:STOREFRONT_SHOP_CODE = 'qihe'
$env:STOREFRONT_APP_ID = 'wx0000000000000000'
$env:STOREFRONT_MERCHANT_ID = '1000000001'
$env:QIHE_TEST_PYTHON = 'E:\LiteShop\tools\python312\Scripts\python.exe'
$env:PLAYWRIGHT_BROWSERS_PATH = 'E:\LiteShop\tools\playwright'
$env:WCC_EXEC = 'E:\LiteShop\tools\WeChatDevTools-2.02.2612020\resources\app.asar.unpacked\node_modules\wcc-exec'

# 额外生成两份示例发布包，离线模拟微信和仅匿名浏览的正式模式 H5 分别使用。
Push-Location -LiteralPath 'packages/mobile-app/storefront'
try {
  foreach ($step in @('build:weapp:release', 'build:h5:release')) {
    pnpm run $step
    if ($LASTEXITCODE -ne 0) { throw "示例包构建失败 $step" }
  }
} finally {
  Pop-Location
}

# 在独立工作区执行，成功和失败都恢复原来的缓存位置和目录。
$originalStore = $env:npm_config_store_dir
Push-Location -LiteralPath 'tests/e2e/v2'
try {
  $env:npm_config_store_dir = 'E:\LiteShop\cache\pnpm'
  pnpm install --frozen-lockfile --offline
  if ($LASTEXITCODE -ne 0) { throw '请核实本机 pnpm 缓存和验收依赖' }
  foreach ($step in @('check', 'test', 'test:templates', 'test:coverage')) {
    pnpm run $step
    if ($LASTEXITCODE -ne 0) { throw "本机跨端验收失败 $step" }
  }
} finally {
  $env:npm_config_store_dir = $originalStore
  Pop-Location
}
```

- `check` 核对自有代码的声明、中文职责和分层。`test` 对接本机 PostgreSQL、Redis、API 和实际编译产物。微信登录、地址、收银台、通知与收货由离线替身驱动，浏览器用 Chromium。每条链独立核对已提交的结果。
- `test:templates` 另用腾讯离线编译器执行微信模板，检查抽屉与背景滚动状态。不能代替微信端真实渲染、触控或商户验签。
- `test:coverage` 在独立临时目录构建带映射的浏览器副本。分端计算场景触达的可映射源码行，未加载块计入分母。此值与单测覆盖率分开记录。

### 交互与重复操作

在 `tests/e2e/v2` 执行 `pnpm test cart-layout operator-layout cart-recovery product-search`，使用当前 H5 与运营台本机构建。新增的[购物车布局](../tests/e2e/v2/scenarios/cart-layout.browser.mjs)核对勾选、金额、触控与键盘、固定底栏和末行；[运营台布局](../tests/e2e/v2/scenarios/operator-layout.browser.mjs)核对桌面密度、手机触达、末列与首列跳转、选图、弹窗焦点和订单筛选。这些场景一并进入普通回归与浏览器覆盖率模式。实际微信屏幕测量与系统安全区仍需真机验收。

在 `tests/e2e/v2` 使用两端最新本机构建，运行 `pnpm test cart-recovery product-search`。覆盖购物车写入成功后回包丢失、重新核对时只读、双击结算只进一页、返回后可再次进入，以及运营商品检索重复回车、改词、乱序返回、清除筛选。等待、冷却及不同业务的处理依据见[交互文档](v2页面交互逻辑.md)。两项也随 `quality.mjs full` 运行。

若 Windows 保留了默认 Redis 端口，先依[端口冲突说明](v2后端从零入门.md#windows-端口冲突)确认本机独立映射，再在启动 API、pytest 或跨端验证的同一终端指定 `$env:QIHE_LOCAL_REDIS_PORT = '46380'`。只在使用该备用实例时设置。不要对已经健康的备用环境重复启动默认 Redis。

### 采购、营销、利润与限时预览

在 `tests/e2e/v2` 执行 `pnpm test supply benefits preview`。沿用上方独立测试依赖、实际浏览器构建与回环 API，每条场景分配独立测试空间。

- [supply](../tests/e2e/v2/scenarios/supply.browser.mjs) 验证放弃采购实收不会写入，确认实收八件，调拨三件后主仓和备货仓合计仍为八件。
- [benefits](../tests/e2e/v2/scenarios/benefits.browser.mjs) 核对本人主动入会和领券，订单原报价 56.70 元，重新核价 55.69 元，收款后核销一份。成本与物流支出共 28 元，毛利 27.69 元。
- [preview](../tests/e2e/v2/scenarios/preview.browser.mjs) 核对受限岗位、签发预览、H5 手输、店主撤销和公开页不变。[微信取图协议](../backend/v2/tests/test_preview_image.py)仅用离线响应，实际体验版扫码另验。

品牌官网在独立目录按[官网手册](../packages/site-app/v2/README.md)进行静态构建与编辑器验收，尚未加入商城检查工作流。

### 商城首访与轮播

在 `tests/e2e/v2` 执行 `pnpm test appearance`，使用已构建的本机 H5 和新分配的隔离实例。首次看到商品且网络空闲后，汇总实际请求过的所有 JS 文件逐一 gzip 后的字节数，包含异步脚本，必须大于零且不超过 204,800 字节。再检查四个 tab、发布样例、轮播拖动暂停、键盘切换和点图进入分类。示例配置来自[五组件首页](assets/plan-45/home-example.json)。微信原生滑动、浏览器触摸惯性和弱网首屏耗时在相应设备上另验。

### 本店图库、经营服务与按件退款回归

在 `tests/e2e/v2` 执行下列命令，使用当前 v2.4 契约和本机构建。三组都包含在 `pnpm test` 和 `pnpm test:coverage` 中。每个场景只操作本次新建的测试店。这里的支付、订阅和短信都是模拟结果。

```powershell
# 先检查验证脚本和前后端分层，再单独跑 Plan 43 的三条跨端流程。
pnpm check
if ($LASTEXITCODE -ne 0) { throw '分层、注释或依赖检查失败' }
pnpm test gallery order-care partial-returns
if ($LASTEXITCODE -ne 0) { throw '本店图库、经营服务或按件退回失败' }
```

| 场景 | 核对结果 |
|---|---|
| [gallery](../tests/e2e/v2/scenarios/gallery.browser.mjs) | 无效图片在本地拒绝。未保存的选图停用后清空。上传成功后丢失回包，重试沿用请求标识，图库只保留一张有效图。建品上架后对照买家加载的 JPEG 内容及实际解码结果 |
| [order-care](../tests/e2e/v2/scenarios/order-care.browser.mjs) | 拒绝授权无写入。分别开启两项模拟渠道，发货后撤销。核对药学登记、按批召回与跟进。站内召回不含批号和联系说明，回原单再读凭证可核对出库批号 |
| [partial-returns](../tests/e2e/v2/scenarios/partial-returns.browser.mjs) | 四件商品分两次各退两件。仓配按两个批次的剩余件数验收。财务首次取消确认无写入，确认后各核实一笔。首笔 33.80 元，次笔含 6 元运费共 39.80 元，累计 73.60 元。两次退款均核实后不可再退 |

服务端另验[跨日与分组退款](../backend/v2/tests/test_partial_returns.py)、[图片真实性及权限](../backend/v2/tests/test_artwork.py)和[撤销、失败重试及私密凭证](../backend/v2/tests/test_care.py)。示例和待验项见 [Plan 43](../plans/plan-43.md)。

### 商城装修回归

沿用上文的本机依赖和隔离环境。对应 [Plan 45](../plans/plan-45.md) 及 [v2.3 契约](api-contracts/v2/README.md#v23-商城首页装修)。先核对共享包和编辑器，再用已构建的本机客户端核实发布与撤回。测试仅在隔离实例运行，不用已有营业数据库或商户资料。

```powershell
# 本地只读校验生成结果、组件版本与枚举，测试无须访问微信或商户。
Push-Location -LiteralPath 'packages/shared-types/v2'
try {
  pnpm.cmd test
  if ($LASTEXITCODE -ne 0) { throw '装修布局或契约不匹配' }
} finally {
  Pop-Location
}

# 先按「新版跨端验收」准备好本机构建和回环服务依赖。场景会自行创建临时店铺及测试账号。
Push-Location -LiteralPath 'tests/e2e/v2'
try {
  pnpm.cmd test decoration
  if ($LASTEXITCODE -ne 0) { throw '商城装修跨端验收未通过' }
} finally {
  Pop-Location
}
```

[装修场景](../tests/e2e/v2/scenarios/decoration.browser.mjs)与普通 `pnpm test` 一起运行，使用[五组件样例](assets/plan-45/home-example.json)。首次创建时丢弃一次成功回包，重试须复用同一请求号。第一次发布修订号为 3。删除图片广告并自动保存后，公开页仍是版本 3。再次发布变为版本 5，回退到首版内容时生成版本 6。撤回后 `home` 为空。微信读取的是本机编译包，浏览器覆盖率模式只构建运营台和 H5。

| 场景 | 操作和判定 |
|---|---|
| 画布 | 登录本店，进入「门店经营」里的「商城装修」。依次选模板、插入区块、调顺序、切预设、复制和删除。缩放不改变实际布局。键盘和触屏需要各自实测 |
| 编辑历史 | 撤销后输入新内容，重做分支消失。手动或自动保存后仍能撤销。替换模板和丢弃修改前确认，取消保留画布 |
| 授权和版本 | 两个有权账号打开同一店铺，第一人保存后第二人再保存。第二人须看到冲突，最新版本保持第一人的结果。店员撤权、切店或退出后不得回显旧稿 |
| 草稿与快照 | 首次发布前买家仍看固定页。先发布一版，再改稿保存，确认买家只看到上一发布。第二次发布后回退，再撤回，确认恢复固定页。另一店不受影响 |
| 低版本和故障 | 无布局、未知版本和非法动作不得执行。查询失败保留重试，公示、类目准入与订单服务不受装修控制。检查发布包与本机包的公开范围差异 |

### 自营门店和售后回归

在 `tests/e2e/v2` 使用上文的独立测试配置，先确认有微信双包和运营台、本机 H5 产物。以下六组场景自动进入 `pnpm test` 和 `pnpm test:coverage`。微信专项单独运行。

| 场景 | 复跑时应看到的结果 |
|---|---|
| [positions](../tests/e2e/v2/scenarios/positions.browser.mjs) | 七个岗位分别登录，核对菜单、只读请求、退出与宽度。店主十个工作区各加验一次窄屏 |
| [management](../tests/e2e/v2/scenarios/management.browser.mjs) | 错误电话被拒，正确档案保存后两类关闭。员工降权后原登录失效，改密后用新口令重新进入 |
| [merchandise](../tests/e2e/v2/scenarios/merchandise.browser.mjs) | 分类改名，建品回执丢失后沿用原请求，编辑与归档恢复只保留一件草稿。异人复核后上架，低库存可查 |
| [returns](../tests/e2e/v2/scenarios/returns.browser.mjs) | 买家取得报价后店长调整运费，按原报价提交不会创建订单。新报价 76.60 元，减价至 52.96 元，必须重新确认。按两个原批次验收，4 件中 3 件复入、1 件隔离。整退后保留签收状态，9 条库存流水不变。七日报表收、退各 52.96 元。排行不计运费，原本 4 件合计 43.96 元，整退后不再上榜。退款少 1 分可查差异且不改账 |
| [statement](../tests/e2e/v2/scenarios/statement.browser.mjs) | 重复或超限行不发请求。5,000 行标准账单可导入并翻页。第二店在同一记账日无这份比较 |
| [storefront](../tests/e2e/v2/scenarios/storefront.browser.mjs) | 买家清空搜索仍保留分组，可回本类全部分组。退出专区和换店后不留受限内容。空车可继续浏览 |

```powershell
# 六项都已包含在 pnpm test 中。单独回归时只保留需要重查的编号。
pnpm test positions management merchandise returns statement storefront
if ($LASTEXITCODE -ne 0) { throw '门店经营、售后或买家切换验证失败' }

# 在两个独立的本机实例中验证实际微信包。微信平台与支付为离线替身。
node wechat/retail.mjs
if ($LASTEXITCODE -ne 0) { throw '微信检索或整退专项验证失败' }
```

[微信专项](../tests/e2e/v2/wechat/retail.mjs)在本机包核查首页和分类搜索，另在示例发布包核查 49.80 元改至 45.80 元后确认、取消重付、交运后整退、实收前拒退及渠道丢失回执后的补查。此单仍为已交运，和上表的已签收后整退分开核对。真机、真实 AppID 和商户服务另验。

## 存量 H5 / Admin

在仓库根目录执行；Admin 将路径改为 `packages/admin-app`。每条必须单独检查退出码。

```powershell
pnpm --dir packages/h5-app typecheck
pnpm --dir packages/h5-app lint
pnpm --dir packages/h5-app test
pnpm --dir packages/h5-app build
```

开发预览：`pnpm --dir packages/h5-app exec vite --host 127.0.0.1 --port 4173 --strictPort`。不要在 `pnpm dev` 后额外插入 `--` 导致参数未传给 Vite。

## Site / 共享包

```powershell
pnpm --dir packages/site-app build
pnpm --dir packages/site-app typecheck
pnpm --dir packages/site-app lint
pnpm --dir packages/site-app test
pnpm --dir packages/shared-types build
pnpm --dir packages/shared-types test
pnpm --dir packages/shared-components build
pnpm --dir packages/shared-components test
pnpm --dir packages/shared-3d-components test
```

Site 先构建以生成 `.next/types`。需要预览生产构建时运行 `pnpm --dir packages/site-app exec next start --hostname 127.0.0.1 --port 4175`，该包没有 `start` 脚本。

## 后端

使用已安装 `backend/requirements.txt` 的 Python 3.12 环境，从 `backend` 目录运行：

```powershell
python -m ruff check .
python -m mypy .
python -m pytest -q --cov=app --cov-report=term-missing
```

本机 2026-09-19 恢复的隔离解释器位于 `C:/Users/Administrator/AppData/Local/Temp/liteshop-backend-plan39/runtime/Scripts/python.exe`。这是临时环境，其他机器仍按 requirements 安装；不要把该绝对路径写进项目配置。既有缓存目录遇到权限错误时可用 `ruff --no-cache`、`mypy --cache-dir <可写临时目录>`，并将 `COVERAGE_FILE` 指向可写临时文件、pytest 加 `-p no:cacheprovider`。这只更换验证产物位置，不减少检查范围。

真实集成只指向本地/隔离测试库；需要 PostgreSQL/Redis 和测试夹具。默认测试不会替代该检查。

```powershell
$env:LITESHOP_RUN_INTEGRATION = '1'
$env:LITESHOP_USE_DATABASE = 'true'
python -m pytest -q integration_tests/test_postgres_redis.py integration_tests/test_real_http_api.py
```

迁移回退只能在明确创建的临时库执行，不把 `downgrade` 列为普通开发库的常规验证。

## 端到端

```powershell
pnpm --dir tests/e2e test
```

配置会启动 H5/Admin/Site 本地服务。真实 API 用例需要本地后端，可用 `E2E_API_BASE` 配置地址；端口冲突用 `E2E_H5_PORT`、`E2E_ADMIN_PORT`、`E2E_SITE_PORT`。报告必须区分通过、失败和跳过，不能把未启动后端的跳过算作通过。

## 全仓与交付检查

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
python scripts/check_enum_sync.py
git diff --check
```

只改一个包时先执行受影响包的命令。UI 另做实际浏览器的视口、键盘、加载/失败、禁用、长文案及 reduced-motion 检查。构建输出中的入口 gzip 和首屏实际依赖图用于体积判断，不能把所有 lazy chunk 总和叫作“首屏体积”。

当前仓库未配置 `test:a11y`、`test:e2e:vite`、`test:e2e:nextjs` 脚本，不再列出不存在的命令。完整 a11y 自动验收仍是待补项。
