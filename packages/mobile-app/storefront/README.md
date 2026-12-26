# 栖和移动商城

在本目录使用 Node 22.22.0、pnpm 9.15.0。这里是独立工作区，安装和构建不使用旧工程的锁文件。Taro 4.3.3、React 18.3.1 和 webpack 5.91.0 在本目录统一锁定。仅安装 Taro 所需的 React 预设，不要求安装其他 UI 框架或样式预处理器。

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build:weapp
pnpm inspect:weapp
pnpm build:h5
```

| 操作 | 用途 |
| --- | --- |
| `pnpm dev:weapp` | 监听源码并更新 `dist/weapp/`。微信开发者工具导入此产物目录 |
| `pnpm dev:h5` | 启动仅监听本机的 H5 开发服务，默认 `http://127.0.0.1:4180/` |
| `pnpm build:weapp` | 本地模拟包，使用游客 AppID，保留合法域名校验 |
| `pnpm inspect:weapp` | 检查已构建包的页面、分包、图标、游客身份与域名校验。输出为未压缩文件字节数，相同文件只统计超过 1 KiB 的内容 |
| `pnpm build:h5` | 生成本机模拟静态站点 `dist/h5/`，需在站点根目录提供 HTTP 服务 |
| `pnpm build:weapp:release`、`pnpm build:h5:release` | 仅在明确配置正式环境时离线构建到 `dist/release/<平台>/`，不上传、不发布 |

## 配置与验证范围

- `package.json` 和 `pnpm-workspace.yaml` 声明独立工程。锁文件由 pnpm 生成。TypeScript 严格检查项目源码，允许 Node 原生测试直接导入带扩展名的纯逻辑。
- `config/environment.ts` 将本地服务固定为 `http://127.0.0.1:8110/api/v2`。本地预览以“本地模拟”标记，首版提供选购指南、站内搜索、访客购物车和服务分包。尚未对接身份、商品与交易，未取得店铺资格或授权时不预置受限内容。
- 微信 `project.config.json` 仅保留游客 AppID 和本地开发选项。Taro 依据平台构建入口写入实际工程目录。正式构建通过环境注入 `STOREFRONT_API_ORIGIN`，仅接受无路径的 HTTPS 域名。微信额外需要 `STOREFRONT_APP_ID`。这些格式检查不能证明已取得该渠道经营权限或完成域名备案。禁止把商户私钥、平台密钥或用户令牌写入客户端。
- `src/app.config.ts` 统一声明四个 tab 与服务分包。页面使用原生组件，自研控件在 `src/components/`。浏览器键盘适配只在 `src/platform/*.h5.*` 中实现。主题尺寸使用逻辑像素，两端禁用重复转换。系统导航与 tabBar 在编译阶段读取调色板。
- `art/` 存放原创静物和图标的 SVG 原稿，`src/assets/` 使用同名导出的本地资源。将静物按原稿尺寸导出 JPEG，图标按透明背景导出 PNG。微信 tab 使用 81 × 81 PNG，原稿和绘图工具不进端内依赖图。
- 开发者工具、iOS 与 Android 真机、微信登录支付和商户联调需分别记录。H5 静态预览与编译只覆盖其实际运行范围。
