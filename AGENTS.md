# LiteShop Agent 协作规则（项目宪法）

> 本文件是所有 Agent（主 Agent 与子 Agent）的强制约束。Agent 启动时必须先读本文件，再读 plans/plan-{i}.md。
> 详细设计依据见 `docs/PRD-v1.3.md`（附录 D 数据模型/契约、附录 E 工程约束）。

**开始编码前必读 [项目编码规范](docs/编码规范.md)**。每个任务先确认所属业务域、入口、相邻实现与调用方。所有新增或改动的自有代码都写准确的中文注释，含短函数、类型、组件、样式、底层工具、脚本、测试和示例。页面负责组装，业务按域收拢，局部组件就近放置，跨页复用再上提。验收时沿一次操作检查成功、失败、重试和退出路径，细则见 §4.0 和 §5.2。

---

## 一、技术栈（不可更改）

### 1.1 前端

**移动首发**　微信小程序为 P0，采用已确认的 Taro + React + TypeScript。登录、支付调用微信小程序原生能力。H5 作为同一工程的可选产物，不阻塞小程序验收。移动端任务先看 PRD §4.7、架构说明「移动商城与微信接入」和设计规范 §27。沿用已具备相应经营资质的前提，按目标 AppID 核对获准范围。

| 分类 | 选型 | 版本 |
|---|---|---|
| 框架 | React 18 | 18.x（函数组件 + Hooks，禁 class） |
| 官网框架 | Next.js 14+ App Router | 14.x |
| 移动商城 | Taro + React 18 + TypeScript，`weapp` 必选、`h5` 可选 | Taro 4.3.3 + webpack 5.91.0，按独立锁文件 |
| 移动控件 | 基于 `@tarojs/components` 自研，原生能力经平台适配层调用 | 与 Taro 配套 |
| Web 构建 | Vite 5+（后台、存量 H5） | 5.x |
| 语言 | TypeScript 5+ | 5.x |
| 包管理 | pnpm + workspace | 9.x |
| 存量 H5 UI 库 | 自研 `@liteshop/ui-kit`，移动交互按需使用 `/mobile` | workspace |
| 后台控件 | v2 在独立工程内自研，使用共享主题。存量自研 `@liteshop/ui-kit`，桌面交互按需使用 `/pc` | 按对应工作区 |
| 官网 UI | Tailwind CSS v4 + 自研展示组件，保留静态渲染 | v4 |
| Web 样式方案 | Tailwind CSS v4 | v4 |
| 动态样式 | CSS 变量 + 内联 style（禁 Tailwind 动态拼接类） | — |
| 状态管理 | Zustand | 5.x |
| 服务端状态 | React Query (TanStack Query) | 5.x |
| 拖拽 | dnd-kit | 6.x |
| 不可变更新 | Immer | 5.x |
| Web UI 动画 | Framer Motion | 11.x |
| 平滑滚动 | Lenis | 1.x（官网） |
| 滚动动画 | GSAP + ScrollTrigger | 3.x（官网） |
| Web 图标 | lucide-react | latest |
| 移动路由与 HTTP | Taro 页面栈、导航与 `Taro.request` | 与 Taro 配套 |
| Web 路由 | React Router 6（后台、存量 H5） | 6.x |
| Web HTTP | Axios | 1.x |
| 表单 | react-hook-form + zod | latest |
| 代码规范 | ESLint + Prettier + Husky + lint-staged | latest |

### 1.2 后端

| 分类 | 选型 | 版本 |
|---|---|---|
| 语言 | Python | 3.12 |
| Web 框架 | FastAPI | 0.115+ |
| ORM | SQLAlchemy 2.0（async） | 2.0+ |
| 迁移 | Alembic | 1.13+ |
| 数据库 | PostgreSQL | 16 |
| 缓存/锁 | Redis | 7 |
| 任务队列 | Celery + Redis | 5.x |
| 认证 | python-jose（JWT）+ passlib（bcrypt） | latest |
| 支付 | 新版采用 `wechatpayv3[async]`，由服务端独立适配微信支付 API v3。微信小程序原生调起收银台，旧版依赖保留 | 按本版锁文件 |
| 文件存储 | 阿里云 OSS / 腾讯云 COS | latest |
| 短信 | 阿里云短信 / 腾讯云短信 | latest |
| 邮件 | SMTP | — |
| 数据校验 | Pydantic v2 | 2.x |
| 日志 | structlog | 24.x |
| 部署 | Docker + Docker Compose | latest |
| Web 服务器 | Nginx | 1.24+ |
| ASGI | Uvicorn / Gunicorn | latest |

### 1.3 基础设施

- 云服务器：阿里云/腾讯云 4C8G 起步
- 普通公开官网部署：Vercel 或自托管 + CDN。自建医疗器械网店按 PRD §4.6.2 核对境内服务器、数据存储和备份恢复条件
- 对象存储：阿里云 OSS / 腾讯云 COS + CDN
- 监控：Sentry + Prometheus + Grafana

---

## 二、领地规则（硬性）

每个 Agent 只能修改自己领地内的文件，跨领地需求写进 final summary 的阻塞项，**不得自行跨领地修改**。

| 角色 | 只能修改的目录 |
|---|---|
| backend-agent | `backend/` |
| mobile-agent | `packages/mobile-app/`（独立工程在 `storefront/`） |
| h5-agent | `packages/h5-app/`（存量 Web 兼容） |
| site-agent | `packages/site-app/` |
| admin-agent | `packages/admin-app/` |
| shared-agent | `packages/shared-types/`、`shared-tokens/`、`shared-components/` |
| 3d-agent | `packages/shared-3d-components/`（三期，独立包） |
| verification-agent | `tests/e2e/`（只新建，禁改业务代码） |
| main-agent（主 Agent） | `plans/`、`docs/`、`AGENTS.md`（不写业务代码） |

**类型一律从 `@liteshop/shared-types` 导入，禁止重复定义。**
**旧版 API 遵循 `docs/api-contracts/v1/`。** 依据用户授权，Plan 40 独立从零实现，使用 `docs/api-contracts/v2/openapi.yaml`，保留旧实现、数据、依赖锁和 v1 契约。现有角色分别只在其目录内的 `v2/` 子目录工作，移动端和集成验证按上表使用各自新增目录。新版有独立的 `@liteshop/shared-types`，由 v2 契约生成。开发基址仅用本机，模拟支付不得进入真实环境。

---

## 三、目录结构

新旧项目并存。新增经营和交易代码先看 [Plan 41](plans/plan-41.md)、[Plan 40](plans/plan-40.md) 和下表，开发与验证都从对应独立目录进入，不能在外层批量更新依赖。查模块先用 [移动端入口表](docs/架构说明.md#从入口到订单)、[运营台入口表](docs/架构说明.md#运营台的十个工作区)、[多店权限](docs/架构说明.md#同主体多店的授权关系) 和 [服务端入口表](docs/架构说明.md#沿一笔订单找代码)。

| 本版目录 | 业务与变更归属 |
|---|---|
| `packages/mobile-app/storefront/` | 四个 tab、浏览、交易、订单与服务分包。`platform/` 放端差异，`services/` 放领域请求，`service/` 仅为用户服务页面分包路径 |
| `packages/admin-app/v2/` | 运营工作台。门店配置、商品批次、订单履约、工单、审计按域维护。与买家端分开处理会话 |
| `packages/shared-types/v2/`、`packages/shared-tokens/v2/` | 从 v2 契约生成 TS 类型与操作表。从同一份 CSS 变量生成原生调色板。按各自脚本检查和构建 |
| `backend/v2/` | `qihe/` 业务分层，`qihe/platform/` 微信适配，`migrations/` 前向迁移，`tools/` 本机启动及验收工具。仅连接新版环境 |
| `tests/e2e/v2/` | 只操作独立测试实例，保留真实客户端与 API 的边界，注明微信替身和真机的差别 |

下方为存量目录对照。维护旧版时沿用既有入口。

```
liteshop/
├── AGENTS.md                     # 本文件（Agent 宪法）
├── 提示词.md                     # IDE 启动主 Agent 的入口提示词
├── docs/
│   ├── PRD-v1.3.md               # 产品需求文档（v1.3 含附录 D/E）
│   ├── 环境准备清单.md           # 电脑环境/软件/依赖清单
│   ├── 工作流文档-v2.0.md        # IDE 多 Agent 调度机制（机制以本文 §八 为准）
│   ├── 设计规范.md               # Design System 完整规范（色彩/字体/间距/圆角/阴影/组件）
│   ├── Skills安装指南.md         # Skills 市面分析 + 安装/使用时机（常驻清单以本文 §8.7 为准）
│   ├── CI-CD规范.md              # CI/CD 流水线 + 质量门禁 + 安全扫描 + Hotfix
│   ├── 数据库迁移规范.md          # Alembic 迁移命名/评审/回滚 SOP + 大表加字段策略
│   ├── 可观测性规范.md            # SLI/SLO + Prometheus 指标 + 告警 + 日志 + Trace
│   ├── 部署发布规范.md            # 部署架构 + 灰度 + 回滚 SOP + 环境隔离
│   ├── API版本管理.md             # 版本演进 + 弃用策略 + 兼容窗口 + 破坏性变更流程
│   ├── 故障响应手册.md            # 故障分级 + 响应流程 + BCP + postmortem 模板
│   ├── api-contracts/v1/         # OpenAPI 契约（阶段 0 产出）
│   ├── error-codes.md            # 错误码表（PRD D2.2）
│   └── verify-commands.md        # 各端验证命令
├── plans/                        # 计划拆解（主 Agent 现场写）
├── packages/
│   ├── shared-types/             # 【shared 领地】
│   ├── shared-tokens/            # 【shared 领地】
│   ├── shared-components/        # 【shared 领地】跨端业务和低代码组件
│   ├── ui-kit/                   # 独立自研基础控件，设计规范 §19
│   ├── shared-3d-components/     # 【3d 领地，三期】
│   ├── mobile-app/               # 【mobile 领地，规划】小程序与可选 H5
│   ├── h5-app/                   # 【h5 领地】存量 Vite Web
│   ├── site-app/                 # 【site 领地，二期】
│   └── admin-app/                # 【admin 领地】
├── backend/                      # 【backend 领地】
│   └── app/{api,core,models,schemas,services,repositories,tasks,enums,errors,main}.py
├── tests/e2e/                    # 【verification 领地】
├── scripts/                      # 自动化脚本（主 Agent 生成）
├── docker-compose.yml
├── pnpm-workspace.yaml
├── turbo.json
└── package.json
```

**当前已存在的文档文件**（你换电脑后只需带这几个文件，其他由主 Agent 生成）：

- `AGENTS.md`（本文件）
- `操作手册.md`（你本人看的逐步 IDE 操作指南，8 步从环境到上线）
- `提示词.md`（主 Agent 入口提示词，复制粘贴到对话窗即可启动）
- `docs/PRD-v1.3.md`（产品需求 + 详细设计附录 D/E）
- `docs/工作流文档-v2.0.md`（IDE 多 Agent 调度特有内容，机制以本文 §八 为准）
- `docs/环境准备清单.md`（电脑环境/软件/依赖）
- `docs/设计规范.md`（Design System 完整规范：色彩/字体/间距/圆角/阴影/组件）
- `docs/Skills安装指南.md`（Skills 清单：6 常驻 + 3 Demo 临时，唯一事实源见 §8.7；含市面分析 + 使用时机）
- `docs/CI-CD规范.md`（CI/CD 流水线 + 质量门禁 + 安全扫描 + Hotfix）
- `docs/数据库迁移规范.md`（Alembic 迁移命名/评审/回滚 SOP + 大表加字段）
- `docs/可观测性规范.md`（SLI/SLO + Prometheus 指标 + 告警 + 日志 + Trace）
- `docs/部署发布规范.md`（部署架构 + 灰度 + 回滚 SOP + 环境隔离）
- `docs/API版本管理.md`（版本演进 + 弃用策略 + 兼容窗口）
- `docs/故障响应手册.md`（故障分级 + 响应流程 + BCP + postmortem 模板）
- `docs/verify-commands.md`（各端验证命令）
- `.env.example`（环境变量模板）
- `.gitignore`
- `.codex/skills/project-radar/SKILL.md`（project-radar 项目内副本 = 全局安装源，主 Agent 初始化时复制到 `~/.codex/skills/`，见 §8.5）

---

## 四、代码要求（硬约束，违反即返工）

### 4.0 代码组织与中文注释

- **职责与注释**　模块说明入口、职责和协作关系。函数、方法、组件、Hook 和类型用中文说明业务含义，简单职责一句话即可。公共 API 用文档注释。按实际情况写清参数、默认值、空值、单位、返回结果、失败行为、状态归属、回调时机和副作用。规则、特殊常量、兼容分支、并发顺序与清理点在实现旁说明原因和遗漏后果。测试解释风险和关键断言。禁逐行翻译、无意义模板和过期注释。
- **范围**　随改随补，示例和测试同步更新。无注释语法的配置由相邻 README 说明。第三方、锁文件、生成文件和压缩产物不手改，维护其源文件、生成脚本和验证步骤。
- **可读性**　主流程按执行顺序阅读，优先有业务含义的命名、具名中间值和提前返回。布尔量可读成判断，有单位的量写明单位。拆开嵌套三元、过深分支和过长调用链，清理失效代码及调试输出。
- **组件与业务归属**　先查同域实现。页面协调数据和操作，有独立交互的列表、工具栏、弹窗、详情等放在场景旁 `components/`。同域跨场景复用提升到 `features/<业务域>/`，跨域且没有业务依赖才进入通用层。状态逻辑提为 Hook，纯函数和常量就近放置。基础组件以类型化属性和事件通信，禁读取业务 store、发请求或裁定交易资格。后端按相同业务语义分层归档，禁止把所有域塞进单个通用文件。
- **执行依据**　目录、拆分判断、请求写法、注释实例和评审清单见 [项目编码规范](docs/编码规范.md)。局部维护尊重既有对外名称、工具链和格式，Plan 40 使用独立工程边界，禁止为统一风格改写旧版。

### 4.1 命名规约（PRD E1.1）

| 类别 | 规约 | 示例 |
|---|---|---|
| 组件文件 | PascalCase | `ProductCard.tsx` |
| 函数/hook | camelCase | `useProductList` |
| 常量 | UPPER_SNAKE | `MAX_CART_ITEMS` |
| 类型/接口 | PascalCase | `Product`、`OrderItem` |
| 后端 DTO | PascalCase + 后缀 | `ProductCreate`/`ProductResponse` |
| DB 表名 | snake_case 复数 | `orders`、`order_items` |
| DB 字段 | snake_case | `created_at` |
| API 路径 | kebab-case 复数 | `/api/v1/order-items/{id}` |
| CSS 类 | kebab-case + BEM | `product-card__title--active` |
| 枚举值 | UPPER_SNAKE | `PENDING_PAYMENT` |
| Commit | Conventional Commits，标题说明和正文用中文 | `feat(order): 支持取消未支付订单` |

### 4.2 后端代码约束（PRD E1.2）

- **分层**：`api → services → repositories → models`，禁止跨层调用
- **异步**　服务的数据库与 Redis I/O 使用 `asyncpg` 和 `redis.asyncio`，禁阻塞事件循环。
- **事务**　业务写入由服务层统一控制事务。SQLAlchemy AsyncSession 用 `async with session.begin()` 或等价工作单元，仓储不得单独提交。
- **Pydantic**：请求 `XxxCreate/Update/Query`，响应 `XxxResponse`，禁 ORM 直接返回
- **金额**：DB Integer 分，Python Decimal 元，Pydantic 输出 int 分
- **时间**：DB `TIMESTAMPTZ` 存 UTC，API ISO8601 带时区
- **空值**：对象 null，数组 []，字符串 ""
- **异常**　按版本使用 `ApiError`。v2 优先调用 `qihe/core/errors.py` 的具名错误函数，明确 HTTP 状态、业务码、翻译键和公开提示。禁 `except: pass`。
- **日志**：structlog 结构化，必含 `request_id`/`event`/`user_id`

### 4.3 前端代码约束（PRD E1.3）

小程序用 Taro 的页面配置、分包、原生组件语义和端内生命周期。主题从共享设计变量生成端内可用样式，样式尺寸只转换一次。组件不得自行调用微信登录、支付或请求接口。按端隔离浏览器 API、HTML、Portal、Web UI 包与 `wx`，受限数据不得写入持久缓存。以下 Tailwind、DOM、React Router、React.lazy 和浏览器工具仅约束对应 Web 工程。

- 具名函数组件 + Hooks，禁 class 组件。按属性与默认值、状态与引用、业务方法、订阅与清理、渲染组织。单组件文件默认导出，组件库集中具名导出。
- Props 必有 `interface XxxProps`，禁 `any`
- React Query 管理服务端状态。局部交互用 `useState`，实例和请求序号用 `useRef`，派生值直接计算。跨页共享的客户端状态再用 Zustand。
- 样式：Tailwind 静态类 + CSS 变量动态值，禁动态拼接 class
- **视觉规范：必须遵循 `docs/设计规范.md`，禁硬编码颜色/字号/间距/圆角/阴影值，一律用 `--color-*` / `--font-size-*` / `--spacing-*` / `--radius-*` / `--shadow-*` 等 CSS 变量**
- **设计质量（impeccable skill）**：子 Agent 完成 UI 后，主 Agent 调用 impeccable `/audit` 做设计审查（排版/色彩/间距/对比度/a11y），上线前调 `/polish` 精细化 + `/harden` 生产就绪检查。CI 里跑 `npx impeccable detect` 60 条确定性规则（不调 LLM）。Impeccable 的反模式库（禁 Inter/Arial/紫色渐变/嵌套卡片/弹跳缓动）与项目设计规范互补，按实际工程读取主题。Plan 40 使用 `packages/shared-tokens/v2/tokens.css` 和设计规范 §26–27
- **图表可视化（chart-visualization skill）**：plan-12 后台数据看板子 Agent 必须加载此 skill，基于看板数据生成 ECharts 规范配置。色板必须对齐 `docs/设计规范.md` 的 `--color-*` CSS 变量，禁硬编码颜色。图表组件按需懒加载（`React.lazy`），首屏 gzip 不超限
- 金额一律 `number`（分），展示前 `formatPrice()`
- 新版由页面或业务 Hook 经 React Query 调用 `services/<业务域>` 的具名服务对象。`api/` 或 `services/http` 统一管理传输和错误，`platform/` 隔离宿主能力。普通 Promise 请求优先扁平 `.then()`，多步顺序操作与清理可用 `async/await`。存量 `src/api/*` 保留原入口。禁止页面和组件裸调网络。
- 所有展示文本走 i18n key，禁硬编码中文
- 错误处理由传输层统一解析 `ApiError`。页面就近提供错误原因与可执行的恢复入口。支付和退款未决、资格撤回等持续状态不能只弹临时提示。
- 路由 React Router v6，配置集中 `routes/`
- 大组件 `React.lazy` + Suspense
- 语义化 HTML，禁 `<div onClick>` 模拟交互
- **写操作按钮必须用 `useDebounceAction` Hook（PRD E16.2）**：loading 期间 disabled

### 4.4 公共代码约束与兼容性管理

公共代码（`packages/shared-types/` / `packages/shared-tokens/` / `packages/shared-components/` / `packages/ui-kit/`）是全端依赖的基石，**破坏性变更会引发连锁返工**。子 Agent 改公共代码必须严格遵循以下兼容性规约。

#### 4.4.1 基础约束

- 公共 API 必须有 TSDoc/docstring 注释（PRD E4.3）
- Taro 移动控件按 §27 自研。存量 H5 与后台基础控件优先自研，按 `docs/设计规范.md` §19 检查真实导出、原生语义、焦点、触控、主题对比度和兼容性。独立 UI Kit 不依赖其他 LiteShop 包，宿主用 shared-tokens 桥接。业务类型、权限、请求、防重复提交与类目规则留在宿主或业务组件。官网共享主题和可公开的 Schema，已有页面按需迁移。
- 面向 Web 的共享交互组件使用 `"use client"`（PRD E2.3），禁 `import.meta.env` / `process.env`
- 低代码组件必含 `version` 字段（PRD D3.1），配合迁移函数

#### 4.4.2 Props 变更兼容性（强制 SemVer）

公共组件的 Props 变更遵循语义化版本判定：

| 变更类型 | 兼容性 | 判定 | 处理方式 |
|---|---|---|---|
| 新增可选 Props | ✅ 向后兼容 | MINOR | 直接合并，调用方不强制更新 |
| 新增必填 Props | ❌ 破坏性 | MAJOR | 必须先给默认值，分两步：先加默认值（兼容）→ 下一版再改必填 |
| 删除 Props | ❌ 破坏性 | MAJOR | 禁止直接删，必须先标记 `@deprecated` + 控制台 warning，至少保留 1 个 MINOR 版本 |
| 改 Props 类型 | ❌ 破坏性 | MAJOR | 禁止直接改（如 `string` → `number`），必须新增 Prop + 旧 Prop 标 deprecated |
| 改 Props 默认值 | ⚠️ 行为变更 | MINOR | 需在 CHANGELOG 显式说明，可能影响调用方视觉 |

**子 Agent 改公共组件 Props 必须在 final summary 说明**：
- 变更类型（新增/删除/改类型/改默认值）
- 兼容性判定（MAJOR/MINOR/PATCH）
- 已做的兼容处理（默认值/deprecated 标记/CHANGELOG）

#### 4.4.3 样式变更兼容性

公共组件的样式变更（CSS 变量/类名/视觉值）遵循以下规约：

| 变更类型 | 兼容性 | 处理方式 |
|---|---|---|
| 新增 CSS 变量 | ✅ | 直接合并，调用方按需覆盖 |
| 删除/改名 CSS 变量 | ❌ | 禁止直接删，必须保留旧变量名 1 个 MINOR 版本，控制台 warning 提示废弃 |
| 改 CSS 变量默认值 | ⚠️ | 需在 CHANGELOG 说明，可能影响未覆盖该变量的调用方 |
| 改 Tailwind 类名 | ❌ | 禁止改已公开类名（如 `card-header` → `card-title`），新增类名可以 |
| 改视觉值（间距/圆角/字号） | ⚠️ | 视觉回归测试（Storybook screenshot）必须跑，差异 > 2px 需 CHANGELOG 说明 |
| 改 z-index 层级 | ⚠️ | 必须更新 `docs/设计规范.md` 的 Z-index 层级表，避免层叠冲突 |

**禁硬编码视觉值**：公共组件内禁硬编码颜色/字号/间距/圆角/阴影，一律用 `--color-*` / `--font-size-*` / `--spacing-*` / `--radius-*` / `--shadow-*` 等 CSS 变量。调用方通过覆盖 CSS 变量实现主题定制，不用改组件源码。

#### 4.4.4 版本号与迁移函数

公共组件包（`packages/shared-components/`）的 `package.json` 必须遵循 SemVer：

```json
{
  "version": "1.2.3",
  "changelog": "docs/CHANGELOG.md"
}
```

**版本升级规则**：
- PATCH（1.2.2 → 1.2.3）：bug 修复，Props/样式无变更
- MINOR（1.2.3 → 1.3.0）：新增组件/新增可选 Props/新增 CSS 变量
- MAJOR（1.3.0 → 2.0.0）：删 Props/改 Props 类型/删 CSS 变量/改视觉风格

**低代码组件迁移函数**（PRD D3.1）：
- 低代码组件 Schema 必含 `version: number` 字段
- 每个版本升级必须注册迁移函数到 `migrations/registry.ts`
- 迁移函数职责：把旧版本 Schema 转换为新版本，保留用户数据
- 禁止删旧迁移函数，至少保留 3 个大版本

```typescript
// migrations/registry.ts 示例
export const migrations: Record<number, (schema: any) => any> = {
  1: (schema) => ({ ...schema, layout: 'flex' }),      // v1 → v2
  2: (schema) => ({ ...schema, responsive: true }),   // v2 → v3
  // v3 → v4 迁移函数（未来新增）
}
```

#### 4.4.5 变更影响检查（子 Agent 必做）

子 Agent 改公共代码时，必须用 Grep 检查调用方影响：

```bash
# 改 shared-types 的类型时
grep -r "import.*XxxType" packages/ backend/

# 改 shared-components 的 Props 时
grep -r "<XxxComponent" packages/

# 改 shared-tokens 的 CSS 变量时
grep -r "var(--color-primary)" packages/
```

**发现调用方 > 3 处时**：必须在 final summary 的"阻塞项"里说明，由主 Agent 决定是否拆分多 plan 协调更新。子 Agent **不得擅自改其他领地的调用方代码**。

#### 4.4.6 CHANGELOG 规约

`packages/shared-components/CHANGELOG.md` 必须维护，每次变更追加：

```markdown
## [1.3.0] - 2026-09-05

### Added
- ProductCard 新增 `showSalesCount` 可选 Prop（默认 false）

### Deprecated
- ProductCard 的 `oldPrice` Prop 标记 deprecated，请改用 `originalPrice`（v2.0 删除）

### Changed
- Button 的 `--color-primary` 默认值从 #ff6b6b 调整为 #ff5252（视觉对比度优化）
```


### 4.5 提交与分支（PRD E1.4）

- 本版 v2 按用户约定统一使用 `feat/plan-41`，后续计划沿用同一分支和 `origin/feat/plan-41`。计划编号用于追踪范围，不再为每个计划新建或推送分支。旧提示词中的按计划建分支、每次推送请示等约定以本节为准。
- 提交沿用 Conventional Commits，保留类型与作用域，标题说明和正文使用简体中文。模块验证通过后小步提交，提交内容只包含本次工作。
- 每完成一个计划，主 Agent 按 §8.2 验收，更新 `plans/INDEX.md` 中的完成度、验证依据和待办，核对待推送提交后执行 `git push origin feat/plan-41:feat/plan-41`。用户已授权本版按计划普通推送，无须重复询问。核实远端与本地提交号一致再报告成功。如有分叉或推送失败，保留本地提交并说明原因，禁止强推。
- 本授权仅覆盖上述分支。合并或推送 `main`、发布、部署均须另行获得用户确认。
- 禁子 Agent 自行 `git push` / `git push --force` / `git reset --hard`

---

## 五、验证要求（PRD E1.5、E15）

### 5.1 各端验证命令

新版 Plan 40 按 [验证命令](docs/verify-commands.md) 在各独立目录执行。先在各自目录验证新版，再按影响范围选择存量命令。禁止用存量测试代替新版验收。

| 端 | 验证命令 |
|---|---|
| backend | `cd backend && ruff check . && mypy . && pytest -v --cov=app --cov-report=term-missing` |
| mobile-app/storefront | `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build:weapp`、`pnpm inspect:weapp`，H5、开发者工具和真机另记 |
| h5-app | `cd packages/h5-app && tsc --noEmit && eslint src --ext .ts,.tsx && pnpm test && pnpm build` |
| admin-app | `cd packages/admin-app && tsc --noEmit && eslint src --ext .ts,.tsx && pnpm test && pnpm build` |
| shared-* | `pnpm build && pnpm test` |
| 集成 | `cd tests/e2e && pnpm playwright test` |

### 5.2 验证规则

- 每次交付按 [编码验收清单](docs/编码规范.md#提交前检查) 自查并说明关键入口、验证结果与未测项。编译通过不能代替业务路径和中文注释检查。

- **子 Agent 完成后必须真实运行验证命令**，把真实输出粘进 final summary
- **主 Agent 5+1 步验收时自己再跑一遍**，数字对得上才算通过
- 禁止通过 `.skip` / 注释断言 / 改测试迎合错误实现
- 验证不通过不得声称完成
- 构建通过 ≠ 功能正确，业务正确性靠单测 + E2E

### 5.3 1a 期验收清单（PRD E15）

主 Agent 在所有 plan 完成后，按 PRD 附录 E15.1/E15.2/E15.3 验收：
- 18 项功能验收
- 11 项非功能验收
- 5 项代码质量验收
- 移动端另验 PRD §4.7 M01–M08 及经营范围适用的 §4.6 C01–C12。开发者工具、Web E2E、微信真机和商户联调分别记录，未执行的项目不能计为通过

---

## 六、安全红线（PRD E11.5）

1. **永不连生产环境**：子 Agent 的 DB/Redis/OSS/支付全指向本地/沙箱
2. **密钥只进 .env**：不得写进代码/AGENTS.md/commit
3. **危险命令需用户批准**：`rm -rf` / `git push --force` / `DROP TABLE` 一律拒绝
4. **支付/鉴权/迁移代码人工 review**：主 Agent 完成后用 AskUserQuestion 请用户 review
5. **不让子 Agent 自行对外发布**：部署/发版/推送镜像全部用户手动
6. **CSRF 防护**：Web Cookie `SameSite=Lax`，敏感写操作校验 Origin。小程序按业务会话鉴权，不依赖浏览器 Cookie 或 Origin 证明身份
7. **XSS 防护**：Web 富文本走 `DOMPurify` 白名单。小程序只渲染经服务端和端内白名单校验的内容及动作
8. **JWT**：HS256，access 2h。v2 过期后重新登录，存量 refresh 7d
9. **bcrypt cost**：12

---

## 七、防抖与幂等（PRD E16，硬约束）

### 7.1 前端防抖

所有写操作按钮必须用 `useDebounceAction` Hook 或等价防抖：

| 按钮类型 | 防抖延迟 | disabled 条件 |
|---|---|---|
| 下单 | 800ms | loading 期间 |
| 支付 | 单次会话内幂等 + loading | paidRef 或 loading |
| 加购 | 300ms | loading |
| 删除 | 500ms | loading |
| 表单提交 | 1000ms | loading |
| 短信验证码 | 倒计时 60s | 倒计时期间 |
| 后台发货/改价 | 500ms | loading |

**禁止**：loading 期间允许重复点击。

### 7.2 后端幂等

所有写操作接口必须实现幂等：

- 订单、支付、购物车和售后等客户端写请求按对应版本契约携带 `X-Request-Id`，同一业务意图的重试复用该值。第三方回调按渠道流水防重
- 后端按调用主体、操作、资源及请求标识去重。Redis 有效期按 PRD E16.3 与各接口约定，数据库保留提交结果
- DB 用 `client_request_id` 唯一索引兜底。v2 明确区分同一意图与同标识不同内容，用事务级锁、持久回执和业务唯一约束防重。第三方网络调用在事务外执行，返回后重新核验状态。
- 重复请求返回已创建的资源，不重复创建

### 7.3 React Query 写操作

写操作 `useMutation` 必须 `retry: 0`，避免后端创建多条。

---

## 八、主 Agent 调度机制（PRD 工作流文档 v2.0）

### 8.1 主 Agent 职责边界

| 职责 | 做 | 说明 |
|---|---|---|
| 拆计划 | ✅ | 读 PRD v1.3，现场写 `plans/plan-{i}.md` |
| 启动子 Agent | ✅ | Task 工具，`subagent_type=general_purpose_task` |
| 监视子 Agent | ✅ | Task 同步等待返回，无需轮询 |
| 5+1 步验收 | ✅ | 查改动/跑验证/查幻觉/抽查/类型检查/重复检测（§8.2） |
| 决定通过/打回 | ✅ | 通过 → 启动下一个；不通过 → 修复模板重启 |
| 交接信息流 | ✅ | 把 final summary 塞进下个 Task query |
| 写业务代码 | ❌ | 子 Agent 才写 |
| 架构变更 | ❌ | 用 AskUserQuestion 请示用户 |
| 本版计划验收后的普通推送 | ✅ | 主 Agent 按 §4.5 推送并核实远端 |
| 其他分支推送 / 合并 main | ❌ | 用 AskUserQuestion 请示用户 |
| 新依赖引入 | ❌ | 用 AskUserQuestion 请示用户 |

### 8.2 5+1 步验收（决定权实现）

每个子 Agent 返回 final summary 后，主 Agent 必须执行：

1. **查改动范围**：`git status` + `git diff --name-only`，越界则 reject
2. **跑验证命令**：子 Agent 报告的命令，主 Agent 自己再跑一遍
3. **查幻觉依赖**：Grep 查 import，对照 package.json / requirements
4. **抽查实现**　沿一个真实操作检查入口、组件、状态或服务与测试，核对中文注释和分层归属。检查成功、失败、反复点击与退出时的行为，发现空壳或不符合 §4.0 时退回修正。
5. **类型检查/构建**：GetDiagnostics 或跑 tsc/mypy
6. **重复检测**（project-radar skill）　按同一版本和可共享边界检查。Plan 40 不跨版本导入旧实现。Grep 搜索新代码是否有与 `.codex/project-context.md` 中已有代码重复的组件/函数/类型。发现重复则 reject，提示子 Agent 复用已有代码。检测规则：
   - 组件名重复 → reject，提示"复用已有组件 {file}"
   - 函数名重复 → reject，提示"复用已有函数 {file}"
   - 类型/interface 重复 → reject，提示"从 @liteshop/shared-types 导入"
   - 枚举重复 → reject，提示"从 @liteshop/shared-types/enums 导入"
   - API 路径硬编码重复 → warn，提示"使用已有 api 封装"
   - CSS 硬编码（非 CSS 变量） → warn，提示"用 --color-* / --font-size-* 等"
   - 组件名相似度 > 80% → warn，提示"与已有组件 {name} 相似，考虑合并"

### 8.3 串行调度与试点校准（go/no-go 关卡）

主 Agent 一条消息只发一个 Task 调用，等返回再发下一个。**禁止并行**（除非用户明确要求）。

**首批不串行跑完 13 个 plan，先做校准试点**（所有质量假设在试点验证前都是纸面的）：

| 批次 | Plan | 卡点 |
|---|---|---|
| 试点批 | plan-01（shared-types）+ plan-04（backend 骨架） | **用户人工逐文件 review** + 记录三个数 → go/no-go |
| 第二批 | plan-05 + plan-06（商品库存 + 订单支付，核心风险区） | **用户人工逐行 review 全部事务与并发代码**（FOR UPDATE / 乐观锁 / 幂等 / 状态机流转 SQL / 金额计算） |
| 后续批 | plan-02+03+07 → 08+09+10 → 11+12+13（每批 3 个） | 每批结束对照试点基线检查三个数，劣化则暂停调整 |

**go/no-go 量化阈值（试点批与第二批通用，全部满足才放行）**：
- 单 plan 验收耗时（含人工 review）≤ 1 个工作日
- 返工次数 ≤ 2 次/plan（5+1 步验收打回重做计 1 次）
- 可留用比例 ≥ 80%（用户逐文件三档标记：直接可用 / 小改可用 / 必须重写）

任一不达标 → **no-go**：先修 Skills 配置 / 提示词 / plan 粒度，再重跑该批，不带病放行。三个数记入 `plans/INDEX.md` 作为基线，后续批次对照看趋势。

**试点批同时干跑 project-radar**（§8.5，雷达自身的假设也是纸面的，三个验证点）：
1. **5 步流程跑通**：`.codex/project-context.md` 成功生成且 6 部分完整（代码索引/分层读指引/风险清单/工作流适配/MVP 清单/需求覆盖矩阵）
2. **[1a] 提取不误报**：MVP 清单只含 PRD §7.1 标注 `[1a]` 的项——若把 `[1b]` 项报为遗漏 = 提取规则失效，需修 §8.5.1 规则
3. **第 6 步重复检测有效**：plan-04（backend 骨架）完成后，radar 能识别 plan-01 产出的 shared-types——若子 Agent 重复定义了已有类型/枚举而 radar 未拦截 = 重复检测失效，需修检测规则

任一验证点失败 → 视同 no-go，先修 radar 配置/规则再重跑，不带病放行。

### 8.4 交接信息流

主 Agent 把上个子 Agent 的 final summary 解析后，提取以下 4 项塞进下个 Task query：
- 已完成：上个子 Agent 完成的任务摘要
- 关键决策：为什么这么设计的决策记录
- 给下一个的提示：必须先看的事项、已知坑
- 阻塞项：需要主 Agent/用户决策的未决事项

交接信息控制在 500 字内，只传关键决策和阻塞项，不传完整 final summary。

### 8.5 项目雷达（project-radar skill，通用全局 Skill）

主 Agent 启动后**第一时间**调用 project-radar skill。

**路径说明**：
- **全局安装**：`~/.codex/skills/project-radar/SKILL.md`（用户手动安装，所有项目共用）
- **项目内副本**：`.codex/skills/project-radar/SKILL.md`（作为安装源备份，主 Agent 在第一步初始化时从项目内副本复制到全局）
- **主 Agent 实际读**：全局 `~/.codex/skills/project-radar/SKILL.md`（如果全局不存在，回退读项目内副本）

Skill 执行 **5 步核心流程**：扫描 → 分析 → 提示 → 需求覆盖检查 → 生成。

**5 步核心流程**：
1. **5 层项目识别**：L0 配置文件 → L1 目录结构 → L2 依赖关键词 → L3 PRD 关键词 → L4 代码模式，综合判断项目类型
2. **动态生成配置包**：按识别结果，现场生成项目专属配置包到 `.codex/skills/project-radar/profiles/{type}.md`（不预创建，主 Agent 根据项目实际情况生成）
3. **分析风险**：基础 14 类 + 配置包专属风险（动态加载）+ 条件触发（契约/幂等按项目类型触发）+ 额外自适应检测项（幻觉依赖/CSS 硬编码/构建体积/测试框架/CI 配置）
4. **提示用户**：用 AskUserQuestion 展示风险报告 + 建议调整产品文档/工作流，只建议不擅改
5. **需求覆盖检查**：自适应关键词提取 PRD 需求点（4 组关键词探测，选命中最多的 2 组）→ 自适应任务载体对照（plans/phases/tasks/issues）→ 遗漏则 AskUserQuestion

**生成产物**：`.codex/project-context.md`（6 部分：代码索引 + 分层读指引 + 风险清单 + 工作流适配 + MVP 清单 + 需求覆盖矩阵，全 {占位符} 动态填充）

**运行时机**（5 步核心流程在不同时机的调用）：
- **每个子 Agent 启动前**：读 `project-context.md` 代码索引章节，塞进 Task query
- **每个子 Agent 完成后**：5+1 步验收第 6 步重复检测
- **每 3 个 plan 完成后**：重新扫描，增量更新 `project-context.md` + 上下文压缩
- **验收前**：自适应定位 MVP 清单章节，对照验收清单检查覆盖

**子 Agent 不直接调用此 skill**，由主 Agent 调用后把结果注入 Task query。

#### 8.5.1 project-context.md 内容

project-radar 在项目内生成的 `.codex/project-context.md` 包含 **6 部分**：
- **代码索引**：已有类型/枚举/函数/组件/CSS 变量/API 路由清单（含文件路径），子 Agent 启动前必读
- **PRD 分层读指引**：3 层分层读（主 Agent 启动读目录+MVP 清单+阶段表 → 拆 plan 时读附录章节 → 子 Agent 只读 plan 文件）
- **风险清单 + 已确认的调整**：记录分析出的风险（基础 14 类 + 配置包专属）+ 用户已确认的调整方案
- **Agent 工作流适配建议**：根据项目规模建议串行/并行、plan 数量、上下文预算、子 Agent 前置上下文注入规约
- **完整 MVP 清单**：从 PRD §7.1 提取**只取标注 `[1a]` 的项**（`[1b]` 项进入 1b 期计划，不计入 1a 期遗漏），验收时逐项检查，如果验收清单项数 < 此清单项数说明验收有遗漏
- **需求覆盖矩阵**：每个 PRD 需求点对应的 plan，确保无遗漏

#### 8.5.2 PRD 分层读指引（3 层）

主 Agent 和子 Agent **禁止一次读全 PRD**（25 万字符会撑爆上下文）。按以下 3 层分层读：

| 层次 | 谁读 | 读什么 | 估算 token | 用途 |
|---|---|---|---|---|
| 第 1 层 | 主 Agent 启动时 | PRD 目录 + §4.7 + §7.1 MVP 清单 + §D8.1 阶段表 | ~1 万 | 拆计划，确保覆盖所有需求 |
| 第 2 层 | 主 Agent 拆每个 plan 时 | plan 对应的 PRD 附录章节（如 plan-05 读 D1.1+E3.1） | ~0.5 万/plan | 把 PRD 需求翻译成 plan 的任务清单 |
| 第 3 层 | 子 Agent 执行时 | 只读 plans/plan-{i}.md（含完整任务清单，主 Agent 已翻译好） | ~0.2 万 | 子 Agent 按 plan 执行，不需读 PRD |

**关键**：主 Agent 拆计划时读第 1 层 + 第 2 层，把 PRD 需求翻译成 plan 的任务清单。子 Agent 只读 plan 文件，plan 文件里有完整的任务清单。

下表保留原 plan 对照。plan-07～09 是存量 H5 范围。新增移动任务以 §4.7、§7.1 和 E15 为准，须覆盖微信登录、微信支付、发货与收货、售后受理和端内验证。移动端方案不授权直接改契约、使用正式凭据、上传小程序或对外发布。

| Plan | PRD 章节 |
|---|---|
| plan-01~03 | D2.4 + E2 + E8.2（shared 层：types / tokens / components，E2.1 五层组件分层） |
| plan-04 | D2.1~D2.5 + E3.4 + E3.7 + E7.2 + E16.6（backend 骨架：认证 / OSS / 短信 / 操作日志 DDL 与写入） |
| plan-05 | D1.1.1 + D1.5 + E3.1 + E3.2（backend 商品 + 库存三层模型） |
| plan-06 | D1.1 + D1.3.6 + E3.3 + E3.5 + E3.8 + E16.3 + E16.4.1~4.2（backend 订单 + 支付，后端幂等） |
| plan-07 | D4.1 + D4.4 + E1.3 + E15.1 #18（加载体验基础封装：Skeleton/PullToRefresh/Empty 全局组件，设计规范 §17.1）（h5-app 骨架） |
| plan-08 | PRD 4.1.2（收藏、商品详情"相关推荐"除外 `[1b]`）+ D6.3 + E15.1 #18（商品列表/详情消费骨架屏与空状态）（h5 商品浏览 + 搜索） |
| plan-09 | D1.3 + D6.5.1~D6.5.2 + D6.6 + E16.2 + E16.4.3（h5 购物车 + 下单 + 支付；运费模板表与计费；前端防抖） |
| plan-10 | D1.4（RBAC 基础版）+ D2.4 + E7.1 + PRD 4.2.10「管理员与权限」+ E15.1 #16-#17（admin-app 骨架 + RBAC + 操作日志） |
| plan-11 | PRD 4.2.2 + 4.2.3（批量发货/订单导出除外 `[1b]`）+ D2.4 + E7.1 + E3.8 + E16.5 + E15.1 #10-#11（admin 商品管理 + 订单管理；商品/订单 API 契约必读） |
| plan-12 | PRD 4.2.1 + 4.2.4 + 4.2.10（商城主题配置 `[1b]`、官网全局设置 `[二期]` 除外）+ D6.4 + D6.5.3 + E5.4 + E15.1 #12-#15（admin 库存 + 运费模板管理 + 数据看板 + 系统设置 + feature_flags + a11y 终检） |
| plan-13 | E15 + E3.1.2 + E12 + E16.7（集成验证：端到端 + 幂等测试用例复核） |

**映射规则（2026-09 深审逐 plan 核对结论）**：
- **13 个 plan 均为 1a 期**（对应 D8.1.1 十周排期）。1b 功能——售后（4.2.7）、会员（4.2.8）、通知中心（D6.1）、商品评价（D6.2）、商城主题配置、低代码搭建器（D3.x）、收藏、标签推荐（D6.7）——**不在本表**，1b 启动时另拆 plan-14+
- **E16 分工**（防重复实现）：E16.2 前端防抖 → plan-09；E16.3 后端幂等 → plan-06；E16.5 后台写操作防抖 → plan-11；E16.6 短信限流 → plan-04；E16.7 测试用例随各自 plan 交付，plan-13 集成复核
- **D6.5 分工**：D6.5.1 表结构 + D6.5.2 计费逻辑 → plan-09（下单链路依赖，批次上先于 plan-12）；D6.5.3 模板管理 API → plan-12
- **E3.8 双引用为有意设计**：plan-06 实现订单状态机，plan-11 后台操作（发货/取消/改价）复用同一状态机

主 Agent 在拆 plan 时，每个 `plans/plan-{i}.md` 顶部写明"PRD 章节：D1.1+E3.1"，子 Agent 只读这些章节。

### 8.6 人工介入红线

主 Agent 遇到以下场景一律用 AskUserQuestion 请示用户：

| 类型 | 场景 |
|---|---|
| 架构决策 | 技术栈变更、服务拆分、DB 表结构大改 |
| 契约变更 | API 字段增删、枚举变更 |
| 资金安全 | 支付、退款、金额计算最终 review |
| 数据安全 | DB 迁移（删列/回填）、生产数据操作 |
| 对外操作 | §4.5 已授权范围以外的推送、发版、部署、域名/证书 |
| 依赖决策 | 引入新的重型依赖 |
| 需求取舍 | 某功能做不做、PRD 与实现冲突 |
| 合并决策 | 特性分支合入 main 前的最终 review |

### 8.7 Skills 配置（唯一事实源）

**常驻 6 个**（5 个市场 skill + 1 个项目内 project-radar，符合 Skills安装指南 §7.1"装 10+ 上下文臃肿"的上限约束）：

| Skill | 用途 | 加载者 |
|---|---|---|
| project-radar | 项目雷达：防重复 / 防幻觉 / 需求遗漏检查，生成 project-context.md（见 §8.5） | 主 Agent |
| code-reviewer | 代码审查（正确性 / 安全 / 性能），审查范围**覆盖前端规则**：CSS 冗余、useEffect 依赖、TS 类型、React 性能（原 frontend-code-review 与 react-best-practices 的检查项并入其提示词） | 主 Agent 验收 + 商业级验收 |
| fix | Prettier + Lint 自动修复格式 / 编译错误 | 主 Agent 验收 |
| git-commit | Conventional Commits 规范提交 | 主 Agent 验收通过后 |
| impeccable | 设计质量：60 条确定性 CI 规则（不耗 LLM）+ /audit 审查 + /polish 精细化 + /harden 生产就绪检查（含 a11y 对比度检查） | 主 Agent 验收 + Demo 阶段 + 上线前 |
| chart-visualization | ECharts 图表配置（色板对齐设计规范 `--color-*`，禁硬编码） | **仅 plan-12 数据看板子 Agent** |

**Demo 阶段临时安装 3 个**（操作手册第二步前安装，风格确认后卸载）：frontend-design、frontend-ui-ux、better-interface（a11y 审查；卸载后由 impeccable /audit + axe-core 承接）。

**不安装**：webapp-testing（E2E 直接用 Playwright 命令，见 docs/verify-commands.md）、pr-creator（主 Agent 自己创建 PR）、update-docs（主 Agent 自己同步文档）。

> 本清单是项目 Skills 的**唯一事实源**，操作手册 / 提示词 / Skills安装指南引用时以此为准。详细市面分析见 docs/Skills安装指南.md。

---

## 九、错误码与 i18n（PRD D2.2、D2.3）

新版的业务错误以 [v2 契约和恢复说明](docs/api-contracts/v2/README.md#错误和恢复) 为准。不得把 v1 的错误码含义、附带字段或令牌续签策略移用到新版。以下为存量示例。

```json
{
  "code": 20303,
  "message": "商品价格已变更，请重新确认",
  "i18nKey": "errors.price_changed",
  "field": "price_cents",
  "details": { "skuId": 123, "oldPrice": 1999, "newPrice": 2099 },
  "requestId": "req_abc123"
}
```

后端默认返回中文 message + i18nKey，前端有翻译则替换。完整错误码表见 `docs/error-codes.md`。

---

## 十、金额规约（PRD D1.2，硬约束）

| 层 | 格式 | 示例 |
|---|---|---|
| PostgreSQL | `INTEGER`（分） | `1999` = ¥19.99 |
| Python | `Decimal`（元），序列化为 int（分） | `Decimal('19.99')` → API `1999` |
| API | `integer`（分） | `"price": 1999` |
| TypeScript | `number`（分） | `const price = 1999` |
| 前端展示 | `formatPrice(1999)` → `"¥19.99"` | — |

---

## 十一、状态机规约（PRD D1.1）

### 11.1 订单正向状态机（orders.status）

5 个状态：`PENDING_PAYMENT → PAID → SHIPPED → COMPLETED`，加 `CANCELLED`。

存量订单按原有乐观锁检查影响行数。v2 在本店交易的事务内锁定原单并读取最新状态，支付结果、订单履约和物流同步分开判定。跨渠道调用前落库并释放行锁，返回后重新加锁复查。禁止在持有资金或库存行锁期间等待微信。门店和商品编辑携带 `revision`，冲突时刷新并重新确认。

### 11.2 工单、退款和存量售后

v2 的工单状态 `OPEN`、`RESOLVED`、`REJECTED` 只描述受理进度。`QUALITY` 工单独立处理。`REFUND` 工单关联本店整单原路退款。未交运且 `REFUNDING` 时保持占用，核实退款后按原分配释放。v2.2 已交运整退须逐批核对实收，合格日用品经明确判定才可复入，其他货品隔离。退款不再改已交运库存，工单已回复不能证明退款到账。以 [订单与退款服务](docs/架构说明.md#沿一笔订单找代码) 和 v2 契约为准。

按 `docs/api-contracts/v1/after-sale.yaml` 与 PRD D1.1.2，售后单从 `PENDING_REVIEW` 进入 `APPROVED`，仅退款进入 `REFUNDING`，需寄回时先经过 `WAITING_RETURN → RETURNED`，最终处理完成为 `COMPLETED`。拒绝与撤销分别为 `REJECTED`、`CANCELLED`。退款单独立记录资金结果。`RETURNED` 仅表示买家已提交退货物流，不证明仓库验收或可再售。

### 11.2.1 同一主体多店的经营权限

首发一个部署只绑定一个自营主体、一个 AppID 和一个直连商户。按 [Plan 41 岗位表](plans/plan-41.md#岗位和操作留痕) 和 [v2 契约](docs/api-contracts/v2/README.md) 划分操作。`ADMIN` 仅标识运营身份，菜单、按钮、请求与响应字段均按本店当前岗位约束。未知岗位和未声明的管理操作拒绝访问。切店或权限失效时清理会话、查询、弹窗与写入草稿。店主维护的资质信息和日常开关不能替代渠道核准。主体、应用和商户信息由部署方核对，不能由客户端参数重定向。

### 11.3 库存三层模型（PRD E3.1）

新版库存以批次为单位，可售件数为有效批次的 `physical - locked` 之和。按门店当地营业日计算到期边界，当前演示采用东八区，已召回和剩余不超过 30 天的批次排除。锁定按效期先后分配，用带条件的更新和分配记录确认实际影响。履约复核原批次，禁止直接改用其他可售批次。各包裹须能对应唯一的承运商与运单号组合。

存量规格的三层字段和 SQL 示例如下。

- `physical_stock`：实际库存
- `locked_stock`：锁定库存（已下单未发货）
- `available_stock = physical_stock - locked_stock`（计算字段）

原子操作 SQL（PRD E3.1.2）：
- 下单锁定：`UPDATE skus SET locked_stock = locked_stock + :qty WHERE ... AND (physical_stock - locked_stock) >= :qty`
- 发货扣减锁定量与实际量，取消仅释放本单未发货的锁定量。均检查原分配、数量及影响行数
- 资金退款不增加库存。退回品先隔离，仅在允许再售且验收合格后按实收处置明细幂等入库。换出品另行锁定出库

### 11.4 专营零售约束

涉及成人用品、医疗器械或药品时，先核对 PRD §4.6–4.7、`docs/架构说明.md` 专营零售章节与 `docs/设计规范.md` §26。监管属性、隐私要求和展示分类独立。受限内容不得通过低代码、搜索、分享、静态缓存或日志泄露。资格、批次、处方和配送要求由服务端按动作复核，证据缺失时停止对应操作。类目设计不授权修改 v1 契约或直接开放经营。

---

## 十二、低代码规约（PRD D3、E2）

### 12.1 Schema 版本管理

- `ComponentSchema` 必含 `version` 字段
- 渲染前调用 `migrateComponent(schema)` 迁移到最新
- 迁移函数只增不改，存储保留原版本

### 12.2 组件分层

| 层 | 职责 |
|---|---|
| L4 业务页面 | Taro 页面、Web 路由页 |
| L3 业务组合 | ProductCard + AddToCartButton |
| L2 低代码 | SchemaRenderer / ProductGrid（可被搭建器配置） |
| L1 原子 | 自研 Taro 控件、Web UI Kit 与桌面交互 |
| L0 Tokens | 共享语义变量与按端输出的主题 |

### 12.3 低代码组件规约

- Schema 驱动：配置项可序列化为 JSON
- 使用同一 Schema，按目标端预览。微信仅渲染已编译的白名单组件，使用体验版扫码验证
- 不引用业务 store：数据通过 props 注入
- Web 组件必含 Storybook Story（PRD E2.4），微信控件提供端内样例和真机记录

---

## 十三、配置文件

- `~/.codex/config.toml`：CLI 模式才需要（IDE 模式不用）
- 仅存量项目中不含敏感信息的公开开发参数可沿用已跟踪的 `.env.development`。新版仅提交占位模板。口令、签名材料与环境私有文件不得提交，客户端只接收明确列出的公开配置。
- `.env.staging` / `.env.production`：不提交 git，部署时注入
- `.nvmrc`：`22`
- `runtime.txt`：`3.12`
- `turbo.json`：Monorepo 增量构建配置

---

## 十四、运维能力分期适用矩阵（唯一事实源）

`docs/` 下部署发布 / 可观测性 / 故障响应 / CI-CD 四份规范头部均放本文矩阵的摘要框；正文超出"1a 期必须"列的能力一律视为**增长期参考**，不作为 1a 期验收项。

| 能力 | 1a 期（必须） | 1b 期 | 增长期（触发：日订单 > 2000） |
|---|---|---|---|
| 部署 | Docker Compose 单机 + tag 回滚脚本 + pg_dump 自动备份 | 同 1a | k8s / 蓝绿部署 |
| 监控 | Sentry + /health + 结构化日志 | + Prometheus 基础指标 | + Grafana / SLO / 告警 |
| 发布 | 服务端脚本部署、备份与 tag 回滚。小程序单独审核、发布和版本兼容验证 | 同 1a | 4 阶段灰度 |
| 值班 | 无（单人 = 随时响应） | 无 | 轮值 |

**超配项归入增长期**（从 1a 期验收清单移除）：SLO 错误预算、7×24 值班、OTel 全链路 Trace、蓝绿部署（PRD E15.2 #28 已改为"回滚脚本演练"）。密钥管理同此：一期 `FIELD_ENCRYPTION_KEY` 文件密钥，KMS 为增长期（PRD D5.1 分期降级说明）。

---

## 十五、附录引用

本 AGENTS.md 是 PRD v1.3 附录 E1 的执行版本。详细设计见：

- PRD 附录 D1：数据模型（订单/售后/库存/SPU/SKU 等 DDL）
- PRD 附录 D2：接口契约（错误码/i18n/枚举/通知/限流）
- PRD 附录 D3：低代码 Schema 版本与缓存
- PRD 附录 D4：架构与性能（多级缓存/ISR/双构建/3D 隔离）
- PRD 附录 D5：安全合规（表单加密/文件上传/支付环境/a11y）
- PRD 附录 D6：新增功能（通知/评价/搜索/库存预警/运费/优惠券）
- PRD 附录 D7：可观测性 DevOps（监控/SourceMap/蓝绿/CI）
- PRD 附录 D8：范围调整与排期（1a/1b 分阶段）
- PRD 附录 E0：闭环性补强清单
- PRD 附录 E1：代码约束（本文件依据）
- PRD 附录 E2：前端组件化与设计系统
- PRD 附录 E3：完整数据模型补遗
- PRD 附录 E4：代码注释规约
- PRD 附录 E5：行业对照
- PRD 附录 E6/E7/E8/E12/E15/E16：SSE 鉴权/接口契约补强/低代码 Schema 示例/订单超时竞态/1a 期验收清单/防抖幂等
- PRD 附录 E15：1a 期验收清单
- PRD 附录 E16：防抖与幂等双层防护

---

**本文件结束**

> 所有 Agent 必须先读 AGENTS.md，再读 plans/plan-{i}.md。违反任何约束即返工。
