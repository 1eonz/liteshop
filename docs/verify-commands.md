# 验证命令

新版从仓库根目录进入相应独立工程，各步骤检查退出码。验证记录见 [Plan 40](../plans/plan-40.md)。存量命令保留下文，不能替代新版验收。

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
  foreach ($step in @('typecheck', 'lint', 'test', 'build:weapp', 'inspect:weapp', 'build:h5')) {
    pnpm run $step
    if ($LASTEXITCODE -ne 0) { throw "移动端验证失败 $step" }
  }
} finally {
  Pop-Location
}
```

微信开发者工具导入 `packages/mobile-app/storefront/dist/weapp`，H5 使用 `dist/h5`。本地构建的游客 AppID 不具备真实微信授权或付款能力。`127.0.0.1` 仅供本机，不能作为真机服务域名。真实联调需另行提供已配置的测试 AppID 和合法 HTTPS 域名。

| 环节 | 验证方法与需要保留的证据 |
|---|---|
| 静态与构建 | 读取脚本，依次确认类型、Lint、单测和 `weapp` 构建的退出码。记录主包、各分包、重复依赖和全包大小。检查 Web 专属模块与密钥未进入微信产物 |
| 开发者工具 | 导入 `weapp` 产物，开启合法域名与证书校验。验证扫码路由、原生导航、分包加载、授权拒绝、过期素材和旧版回退 |
| 端内与真机 | 在不启动 H5 服务的条件下按 [M01–M08](PRD-v1.3.md#473-验收场景) 逐项验证，叠加适用的 [C01–C12](PRD-v1.3.md#46-成人用品医疗器械与药品零售)。列出系统、微信、基础库、包版本、网络、操作、预期与实际结果 |
| 支付与履约 | 本地模拟覆盖取消、重复回调、晚到账、退款与发货重传。获准的商户联调单列证据，对照微信与服务端记录查单、收货和对账。模拟、编译、支付弹窗均不能证明真实收款 |
| 可选 H5 | 启用时单独验证 `h5` 目标的浏览器路由与可用渠道。下方 Vite 与 Playwright 命令仅覆盖对应 Web 工程 |

验证记录只留脱敏证据。以上流程不包含上传、提审、发布或生产支付。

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
