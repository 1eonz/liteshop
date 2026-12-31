# 栖和独立后端

从本目录 `backend/v2` 执行所有命令。入口是 [qihe/main.py](qihe/main.py) 的 `create_app`，业务契约见 [OpenAPI](../../docs/api-contracts/v2/openapi.yaml) 和 [联调约定](../../docs/api-contracts/v2/README.md)。日常开发使用下文的回环模式。独立部署的预检、镜像切换、备份和恢复见[单机演练手册](ops/README.md)。样例店铺、审核资料、商品和物流均为虚构，不能用于真实经营。

[自营多店维护与空白开店](#自营多店与经营维护)使用独立命令。下文的初始演示配置与真实店分开。

## 本机启动

准备 Python 3.12、Docker Compose V2 或更新版本、`postgres:16-alpine` 与 `redis:7-alpine` 本机镜像。已具备独立虚拟环境时，直接使用其中的解释器。Windows PowerShell 示例使用当前开发机 E 盘路径，其他机器替换工具路径即可。

```powershell
# 仅将依赖安装进独立的 Python 3.12 环境。已有相同依赖时可跳过安装。
$py = 'E:/LiteShop/tools/python312/Scripts/python.exe'
$env:UV_CACHE_DIR = 'E:/LiteShop/cache/uv'
$env:UV_DEFAULT_INDEX = 'https://pypi.org/simple'
uv pip install --python $py -r requirements.txt

# 首次生成本目录 .env，已有文件不覆盖。prepare 只启动隔离容器、升级迁移和补入缺少的演示门店。
& $py -m tools.local init
& $py -m tools.local prepare

# 持久化演示环境与临时验收环境二选一，均使用 8110。按 Ctrl+C 正常停止 API。
& $py -m tools.local serve
```

若要在测试库操作，先结束同端口的 API，然后运行 `& $py -m tools.local sandbox`。它会在专库中新建随机 schema，执行真实迁移与初始化。重启 sandbox 得到全新状态。专库沿用本机管理员口令，订单、地址、会话、缓存和审计均独立。程序不自动删除之前的测试 schema，反复运行会占用本机磁盘。

另开终端访问 [健康检查](http://127.0.0.1:8110/health)、[本店服务](http://127.0.0.1:8110/api/v2/shop) 和 [契约](http://127.0.0.1:8110/openapi.json)。所有业务路径以 `/api/v2` 开头。允许来源为 `http://127.0.0.1` 和 `http://localhost` 的 4180、4181 端口。原生小程序直接携带业务头，无需浏览器 Cookie。本机配置仅限回环，不能供真机或公网微信通知访问。

| 资源 | 隔离方式 |
|---|---|
| Compose | 固定项目 `qihe-v2`，只启动本目录 `compose.yaml`，不会拉取或发布镜像 |
| PostgreSQL | `127.0.0.1:55460`，演示库 `qihe_v2`，测试库 `qihe_v2_test`，独立卷 `qihe_v2_postgres_16` |
| Redis | 默认 `127.0.0.1:56380`，演示前缀 `qihe:v2:demo:`，测试前缀包含随机 schema，独立卷 `qihe_v2_redis_7` |
| 环境 | [配置入口](qihe/core/config.py) 只读取本目录 `.env`，不向上搜索，不从外部 URL 选择数据库 |
| 迁移 | `alembic.ini` 只声明本目录迁移路径和 Ruff 生成后格式化钩子。连接仅由 [迁移入口](migrations/env.py) 提供。Windows 的 Alembic 按系统编码读取 ini，因此这里用中文解释其 ASCII 配置 |

若 Windows 保留了 56380，先确认本机已有使用同一份 Redis 凭据的隔离服务。例如回环端口为 46380 时，在启动 API、pytest 或跨端验证的 PowerShell 会话中先执行 `$env:QIHE_LOCAL_REDIS_PORT = '46380'`。仅支持 1024 至 65535 的十进制端口。变量只改变 HOST 客户端连接的回环端口，不创建容器、不重写 .env 或 Compose 映射。关闭终端或执行 `Remove-Item Env:QIHE_LOCAL_REDIS_PORT` 后，新进程恢复默认。DRILL 和 RELEASE 始终连接容器内的 `redis:6379`。

启动检查失败后先用 `docker compose -p qihe-v2 ps` 确认端口与健康状态。修复本机配置后可重复执行 `prepare`。已有门店的订单、库存、登录口令和营业开关不会被重置。若丢失 `.env`，应恢复与已有数据卷匹配的配置和字段密钥，不能靠重新生成口令解密历史数据。仅停用依赖可运行 `docker compose -p qihe-v2 stop`，保留全部数据卷。

演示环境从 `qihe_0003` 升级时先完成备份和人工复核，再执行 `prepare` 或单独执行 `migrate` 后启动持久化 API。[qihe_0004](migrations/versions/qihe_0004_order_channel_identity.py) 仅为 `orders` 增加可空的 `wechat_app_id` 和 `wechat_merchant_id`，保留全部历史数据，不按当前配置回填。启动就绪检查会读取两列。旧微信单缺少标识时仅保留核对与历史查询，需按原交易凭据人工核实。修复采用后续迁移向前恢复，禁止自动删除历史字段。回退需先人工复核，并在隔离副本中验证备份恢复。

## 示例身份与联调

| `X-Shop-Code` | 店名 | 初始经营开关 | 运营员 | 本地密码所在变量 |
|---|---|---|---|---|
| `qihe`，默认 | 栖和 | 两类开启、药师在岗 | `operator` | `QIHE_ADMIN_PASSWORD` |
| `songyu` | 松屿 | 两类关闭、药师离岗 | `operator` | `SONGYU_ADMIN_PASSWORD` |

在本机编辑器打开 `backend/v2/.env`，按对应变量取值。不要在聊天、脚本、截图或日志中打印密钥和口令。`.env.example` 只列变量名。管理员密码只在初次导入时生成 bcrypt 校验值，改动环境文件不会修改已存在的管理员。

1. 商家登录使用 `POST /admin/sessions`，传 `username` 和 `password`。买家 `POST /sessions` 在 `LOCAL` 模式传 `mode` 与本设备随机的 `code`，同店复用同一设备码可找回原演示订单。设备码在演示中等同登录依据，请勿共享。`WECHAT` 只接收原生登录换取的一次性凭据。
2. 买家与运营员使用各自的 `Authorization: Bearer …`，有效期两小时。注销通过 `DELETE /sessions/current` 即时作废会话。不提供无感续期，失效后重新登录并核对原操作。
3. 普通写请求带唯一 `X-Request-Id` UUID。断网重试保留原标识与内容，变更参数重新生成。同店、主体和操作下的标识冲突返回 409。回执保存内容摘要和资源引用，每次重读最新授权与状态。平台通知只按原始报文和商户交易身份核实。
4. 专区通过 `POST /age-confirmations` 主动提交 `confirmed=true`。登录后同时带授权头，拿到的 `agePass` 只放内存，使用时带 `X-Age-Pass`。游客凭据第一次随已登录的买家会话使用后绑定该会话。运营会话不能发起或绑定买家声明。声明 20 分钟有效，经营版本变化后立即失效。关闭类目后仅已登录买家可声明以查看本人历史订单与售后，新浏览、下单和履约仍被阻断。声明不具备实名证明效力。
5. `POST /quotes` 的有效期为 10 分钟。按商品累计多规格购买上限，本地日用品、私密商品、OTC 分别限 20、6、2 件。按组运费分别为 600、800、1000 分。青海、西藏、新疆普通组每组加 800 分，药品不配送到这三个地区。演示只识别大陆省级行政区域简称或全称。报价和提交地址的省份字符串需一致。库存按东八区日期判断，30 天内到期与召回批次全部排除。
6. `POST /orders` 原子消费报价、按效期锁定批次并按需扣减购物车选中数量。未付款有效期 30 分钟。`POST /orders/{orderId}/payments` 先持久化支付尝试。仅本机环境提供 `POST /local/payments/{paymentId}/results`，`SUCCESS` 入账，`CANCEL` 结束本次尝试后允许重新支付，`PENDING` 留待 `payment-checks` 核实。未选择任何模拟结果就查单时，本机按未支付关闭本次尝试。
7. 收款后按履约组各提供一份物流，一次出库同时扣减在库和锁定量。公司与运单号会去掉空白，按公司标准编码与单号忽略大小写比对。例如顺丰、顺丰速运和 `SF` 视为同一公司。同一订单内重复、空白或缺组返回 422 并保留库存。不同公司可分别使用同号。`shipping-checks` 只查证或补传物流。取消只释放本单占用。售后按订单行受理，未发货可按原流程申请 `REFUND` 整单原路退，已交运订单须申请整单或按件退回并经实收核验。质量投诉不因拆封、召回或停业而屏蔽。
8. 启动 API 时每 30 秒扫描超时订单、未决退款和待同步物流。单独执行 `& $py -m tools.local expire` 只处理一轮演示库，不清理历史订单。渠道未确认关闭时保留占用。已取消单收到可唯一归属的迟到款，会持久化自动退款事件并按原编号核实，原单维持取消且不再释放库存。多笔冲突或无法明确归属的资金异常保留记录并冻结自动履约，需人工核对。

## 代码入口与微信边界

- [身份](qihe/services/identity.py)、[店铺范围](qihe/services/shops.py)、[目录](qihe/services/catalog.py) 与 [订单复核](qihe/services/order_views.py) 共用服务端权限。订单摘要无商品名和地址。地址、订单配送快照、工单、召回原因和微信身份字段由 `QIHE_FIELD_KEY` 加密。
- [工作单元](qihe/services/context.py) 统一管理事务。支付、退款和发货在平台调用前落库并释放数据库锁，Redis 短租约防止同时提交。回到事务后重新锁定订单、核对身份和终态。同一订单的最终资金处理见 [收款](qihe/services/settlement.py) 和 [退款](qihe/services/refunds.py)。
- [原交易校验](qihe/services/channel_scope.py) 在微信建单时固定 AppID 和直连商户号。缺失、切换应用、切换商户或环境模式不一致时，保留原单与占用，详情显示核对提示，不下发发货地址或确认收货参数。预支付、主动查关单、通知入账、退款、出库、平台补传、签收和自动补偿均不得由新渠道接管。切换 AppID 后原买家会话失效，新应用不能读取原买家历史。核对并恢复原配置后才能按原编号继续处理。退款等待平台期间若新出现异常到账或原流水变化，不自动核销或释放占用。
- [微信支付](qihe/platform/wechat.py) 使用 `wechatpayv3[async]==2.0.4` 的 `AsyncWeChatPay` 和微信公钥模式。该第三方 SDK 没有公开的传输钩子配置，当前适配层只在固定版本的 HTTP 客户端上加路径、公钥 ID 和时间校验。升级时复跑协议用例，核对 SDK 的客户端入口及验签行为。`WECHAT` 模式要求 `.env.example` 中所有 `WX_*` 变量齐备，商户 PKCS#8 私钥与微信公钥正文只通过私密配置提供。缺少凭据时启动失败，演示门店不能被真实渠道受理。
- [小程序接口](qihe/platform/mini_program.py) 负责登录、发货和确认收货查询。顺丰只传收件电话掩码末四位，其他物流不传。核对原商户、交易流水、付款人、全部包裹与完成标记，状态 3、4 才确认已收货。状态 6 不能作为已收货依据。微信客户端取消后查到 `NOTPAY` 才可手动重用原支付单号，`USERPAYING` 或未决状态继续查证。
- 宿主机 `HOST` 与隔离演练 `DRILL` 不再接受微信配置。仅显式选择 `RELEASE` 的独立环境允许加载真实渠道。当前只运行本机演练和合成资料的离线检查。商户开户、经营资质、真实发货公司编码、正式 AppID 权限、微信回调公网入口、商户资金与真实设备均未联调。不要把本机映射、演示数据和口令带入正式环境。

## 列表与运营统计

列表由 [分页查询](qihe/repositories/base.py) 在一条 PostgreSQL 语句中计算可见总数与当页数据。排序相同时按主键稳定排序，越界页保留总数。公开商品先校验门店范围、声明、发布状态、图片、必填资料与规格，再按标题和副标题做字面子串搜索，`%`、`_` 和反斜线均按原字符处理。订单列表不读取商品快照和配送密文，工单只解密当页正文。单品、支付与库存写操作仍按原顺序加锁。

[概览查询](qihe/repositories/operations.py) 在同一快照内按店铺汇总。药师离岗影响购买，不影响资料齐全的已启用商品计数。低库存按这些商品下的每个规格汇总有效批次的在库量减锁定量，剩余不超过本规格预警数（默认 5 件）即计入，零可用批次也计入。待发货须同时满足 `PAID` 与 `SUCCESS`。实收金额合计包括 `SUCCESS` 和 `REFUNDING`，扣除已核实的部分退款，已退清的订单不计，超过契约整数分上限返回 409。

使用 `& $py -m tools.benchmark` 在新建专库命名空间生成 1,000 个商品、2,000 个规格、4,000 个批次和各 5,000 条订单与工单。仅在本机模拟模式运行，使用虚构样单复制列表数据，不再发起收款或扣库存。单进程 ASGI 每项预热两次，再取七次中位，列表每页 20 条。下表为同机两轮实测，单位为毫秒，不含外部网络、造数、认证和测试侧校验耗时，不作为线上时延承诺。

| 查询 | 优化前 | 优化后 |
|---|---:|---:|
| 公开商品首页 | 219.7 | 23.4 |
| 公开商品第 20 页 | 232.4 | 27.5 |
| 运营商品首页 | 287.4 | 21.8 |
| 运营订单首页 | 174.7 | 16.4 |
| 运营订单第 125 页 | 265.2 | 16.8 |
| 工单首页 | 141.6 | 15.2 |
| 审计首页 | 119.9 | 14.8 |
| 运营概览 | 516.8 | 33.4 |

## 验证

```powershell
# 从 backend/v2 执行。依赖容器须已健康，测试自行创建专库和独立 schema。
& $py -m ruff check .
& $py -m ruff format . --check
& $py -m mypy .
# 以下命令读取本版演示库，须先 prepare。只验证测试库升级和模型差异可单跑 tests/test_order_migration.py。
& $py -m alembic check
uv pip check --python $py
& $py -m pytest -v --cov=qihe --cov-report=term-missing
# 查看含分支的精确值，逐个核实支付、库存和订单相关模块均达到 95%。
& $py -m coverage report --precision=2 --show-missing
```

`pyproject.toml` 在本工程内开启严格类型检查、分支覆盖，并跟踪 SQLAlchemy 使用的 greenlet。`tests/test_contract.py` 核实实际注册的方法、路径与操作标识，并用临时回环端口启动 Uvicorn。`tests/client.py` 根据契约校验业务响应。`tests/test_transactions.py` 通过真实并发和库存快照核实锁定、回滚与退出。`tests/test_wechat_flow.py` 使用内存渠道固定竞态时序。`tests/test_wechat_protocol.py` 使用真实 SDK、当次临时密钥和拦截的 HTTP 传输，整个流程不访问微信。

[历史升级](tests/test_order_migration.py) 在专库先建 `qihe_0003` 再连续升级两次并检查模型差异。[原交易](tests/test_order_channel.py) 和 [履约异常](tests/test_fulfillment_guards.py) 同时检查拒绝状态、库存与渠道调用次数。[退款](tests/test_refund_guards.py) 在响应返回前插入另一笔已核实的异常到账或改变流水，核对是否保留工单及原占用。[分页](tests/test_pagination.py) 在独立写事务未提交时核实可见总数、资料、字面搜索、有效库存和实收金额。

### Plan 40 本机复验记录

本轮使用 Python 3.12.10、PostgreSQL 16 和 Redis 7。Ruff 检查及 93 个文件的格式检查通过，mypy 严格检查 92 个源文件通过，78 个安装包兼容。测试专库的 Alembic 版本为 `qihe_0004 (head)`，`command.check` 返回 `No new upgrade operations detected.`。本轮未升级持久化演示库。

`pytest -v --cov=qihe --cov-report=term-missing` 实测 60 项全部通过，耗时 141.52 秒。全量语句命中 2,816 / 2,823，分支命中 679 / 692，综合覆盖率 99.43%。沿用现有全量范围与分支统计。核心模块覆盖率按 `coverage report --precision=2` 复核如下。

| 模块 | 语句与分支综合覆盖率 |
|---|---:|
| 库存、报价、订单、订单复核、补偿、微信支付与小程序适配 | 各 100.00% |
| 支付发起与查单 | 98.84% |
| 资金入账与核销 | 98.82% |
| 退款 | 98.36% |
| 履约 | 98.09% |
| 工单 | 99.07% |

尚未直接触发的核心分支包括渠道返回时其他请求已写入回执或核实退款、回调定位后对应支付记录缺失等。离线结果不能代替微信真机、商户联调或资金与迁移代码的人工复核。


## 自营多店与经营维护

[Plan 41](../../plans/plan-41.md) 在新版内增加 22 个操作，[Plan 45](../../plans/plan-45.md) 再增加 2 个装修操作。[Plan 43](../../plans/plan-43.md) 增加 8 个素材、服务与经营操作，并在原单与工单上扩展按件退回。总计 71 个操作、114 个模型。`LOCAL` 提供模拟结果路由，其他模式不注册该路由。旧版 API、购物库和依赖锁独立保留。以下命令以当前独立环境为准。公网部署、真实微信交易和迁移至商户环境需另行复核。

### 空白门店与样例门店

在已按上文准备本机 Python、`.env` 和两个容器的前提下按需选择。只做空库开店时不要调用 `prepare`，该命令会额外导入两个演示门店。空白开店可在同一主体下重复用于不同店号。示例命令需在自己的本地开发环境运行，自动验收用全新测试 schema，不向持久化库添加测试店铺。

```powershell
# 从 backend/v2 启动已在本机准备好的 PostgreSQL 与 Redis，不拉取镜像。
$py = 'E:/LiteShop/tools/python312/Scripts/python.exe'
docker compose -p qihe-v2 -f compose.yaml --env-file .env up -d --wait --pull never
if ($LASTEXITCODE -ne 0) { throw '请先检查本机容器' }

# 仅前向升级到当前版本，不导入样品。先人工核验目标库、备份与变更再执行。
& $py -m tools.local migrate
if ($LASTEXITCODE -ne 0) { throw '升级失败，暂停开店' }

# 示例店号、名称和账号只供本机。开店时按提示在隐藏输入框中输入并再次确认独立随机口令。
& $py -m tools.open_shop --code local-example --name 本机示例新店 --owner example-owner
if ($LASTEXITCODE -ne 0) { throw '请核对店号与开店条件' }

# 只需初始的栖和、松屿演示资料时单独选择以下命令，已有门店不覆盖。
# & $py -m tools.local seed
```

- `open_shop` 只在交互终端收取口令，无明文命令行参数或 HTTP 开店入口。账号 3 至 40 个字符，以小写英文字母开头，可含小写字母、数字、下划线与短横线。口令至少 12 个字符，最多 72 个 UTF-8 字节。请用密码管理器为每店生成独立口令。店号 1 至 40 个小写字母、数字或短横线，创建后不能改。重复执行同一店号直接拒绝。
- 开店只写门店、店主和操作记录。停用两类受限商品，药师初始离岗，无商品、买家、员工共用口令或代填的资质。用 `X-Shop-Code` 指定已建立的店号，登录后核对 `getAccess` 和 `getStoreProfile`。档案未登记的联系电话、经营公示和依据编号返回空字符串。
- 同一部署仅一个自营主体、一个 AppID 和一个直连商户，多店不能互相接管交易。`LOCAL` 只创建演示店，`WECHAT` 对实店固定应用和商户号。已有店的模式或渠道不一致时拒绝新建。测试用 `offline_app` 只在独立测试 schema 内仿真渠道，不允许据此切换实际业务环境。
- 店主、店长、商品、复核、仓配、客服、财务的具体权限见 [岗位表](../../plans/plan-41.md#岗位和操作留痕)。服务按 `operation_id` 授权，未登记的后台动作默认拒绝。变更员工或改密会立即撤销其所有会话，重新启用不恢复旧登录。改密后网络中断时先使用新口令登录。服务端不回显原口令。
- [档案服务](qihe/services/shops.py) 要求已有依据编号、客服电话、公示和带时区总期限。开启分项许可须另填该项期限，OTC 另需药学服务说明。有效期限取更早者。改档案后重新开通营业与药师开关，重新取得专区声明。商家自填依据不能代替实际经营资质、类目和商户核验。

### 商城首页装修

店主和店长使用本店 `SETTINGS` 权限，通过 `GET /api/v2/admin/store-pages` 读取[草稿与快照](qihe/services/store_pages.py)。首次读取的装修修订号为 1，草稿为空，不写库。每店至多 20 份草稿，每份最多 20 个区块。[组件和素材白名单](qihe/schemas/store_pages.py)限制展示及跳转范围，商品价格、可见性和交易资格仍按原接口实时判断。

用 `PUT` 向同一路径提交修订号和一次操作。`CREATE` 新建、`SAVE` 保存、`DELETE` 删除非首页草稿。`PUBLISH` 只发布已保存内容，`WITHDRAW` 恢复固定首页，`RESTORE` 恢复上一版快照。访客读取 `GET /api/v2/shop` 的 `home` 时只收到生效的组件和版本信息。未发布、撤回或出现未知组件版本时返回空值，使用固定首页。

同一写入重试沿用 `X-Request-Id` 和原请求体，服务返回当前状态。冲突返回 409，须先重读再决定是否重做，不能直接覆盖其他人的修改。未知页面返回 404，非法配置、字段不匹配或发布空白页返回 422。测试使用本机独立 PostgreSQL schema 和 Redis 前缀，在本目录运行 `python -X utf8 -m pytest -q tests/test_store_pages.py tests/test_contract.py tests/test_order_migration.py` 可检查发布、回退、权限、并发与旧店升级。

### 商品、批次与履约

1. 按监管类目维护展示分类，新建商品默认为下架。按原修订号提交完整规格，重量以克计，预警以件计，价格以分计。新规格省略 `id`，已入库或被购物行引用的规格不能移除或改名。非处方药补齐警示、批准依据、厂家与说明。受限商品最后编辑者不能自行上架。归档与恢复均保留原单和批次，恢复不会自动上架。公开搜索在可见范围内按标题全等、前缀、子串和副标题匹配分级，再稳定分页。
2. 演示店的 `DAILY` 可用 `towel`、`bottle`、`mask`、`pouch`，`PRIVATE` 可用 `massage`、`ring`，`OTC` 可用 `vitamin`、`ointment`、`lozenge`。实店另设 `QIHE_APPROVED_ARTWORK`，格式为店号、监管类目到已核验实物图键的 JSON 对象。例如 `{"shop-a":{"DAILY":["approved-towel"]}}` 仅说明结构。键为小写字母开头、全长不超过 64 的小写字母数字短横线组合，需全局唯一且不能为演示键。客户端需用同一批核准素材按键匹配。缺清单时禁用这些随包键。本店上传图另按有效状态和类目核对，后端不接收任意 URL。
3. [运费](qihe/services/freight.py) 每类恰好一条默认规则，每省仅在同类目内覆盖一次。`COUNT` 按件、`WEIGHT` 按克，超出首段的余量按续段向上取整。`BLOCK` 禁运及药品现行禁区优先。无实重的历史规格只能按件报价，实店未配置默认禁运。编辑后旧报价须重算，已成交单保留原运费，若收紧禁运则暂停支付和交运。
4. [调整](qihe/services/adjustments.py) 只允许一次一个动作。依据加密留存，备注不返回买家。更正地址须同省，减价只允许未曾尝试支付的待付款订单。收银台已调起时先核对原单，不能用改价覆盖在途资金。取消仅限已核实未付且无活动支付单的原订单。发货地址仅对能交运且有交运权限者可见。
5. [退回](qihe/services/returns.py) 对已发货或已收货订单明确申请 `returnRequested=true`。省略 `returnQuantity` 维持整退，指定正整数则只退原单指定规格。仓配按原 `dispatchLots` 核对申请范围内的规格、批号与剩余件数。相同批次有不同状态时分行提交，规格、批号、状态和处置相同的件数合并。`restock=true` 表示仓配已核对原条款允许再售、实物密封合格并明确选择复入。只接受当前合格、条款未变的日用品。其他物品须隔离。验收成功只记录库存去向，财务核实原路退款时不重复回库，不抹去原发货或收货事实。暂不处理换货。
6. [库存流水](qihe/services/ledger.py) 记录逐批变化和结余。召回、实收待检与隔离不增加可售量。原单占用、释放、出库与合格复入在同一事务写流水。以订单或规格查本店数据。迁移前流水留空。
7. [日账核对](qihe/services/books.py) 以东八区的本地核实日记收款、正常退款与迟到款退款，保留异常到账的复核标识。仅导入按门店拆分的完整标准行，每次至多 5,000 行。按方向、商户单号、渠道流水和整数分核对，方向内重复编号拒绝。结果仅供复核，不会发起支付、退款、出库或自动改账。七日趋势按实际收退款核实日计算，前十商品从期内成交订单行扣除已核实的退回件数。平台记账日不同需另查跨日明细，标准行不能证明真实商户已结算。

### Plan 43 本机经营能力

按 [v2.4 契约](../../docs/api-contracts/v2/README.md) 处理。前向迁移依次为 [0008 分次退回](migrations/versions/qihe_0008_partial_returns.py)、[0009 商品图库](migrations/versions/qihe_0009_artworks.py) 和 [0010 通知与经营资料](migrations/versions/qihe_0010_order_care.py)。隔离测试会自动迁移测试空间，持久库升级、支付和权限变更须先人工复核。旧订单没有证据的字段继续留空。

### 采购、核算与会员

[0011](migrations/versions/qihe_0011_supply.py) 保留主仓批次，分仓沿用同一批号和效期。采购收货同时登记原库存流水。盘点、调拨、采购退回另见分仓流水。仓配不能读取供应商联系方式或进价。[0012](migrations/versions/qihe_0012_order_costs.py) 按订单修订物流支出和手工成本，历史单缺采购价时保持待核。利润按北京收款日统计，原单行实收扣掉已核实退款、留存件成本和实际物流支出。

[0013](migrations/versions/qihe_0013_marketing.py) 仅对自愿加入的会员开放本店纯日用品活动。原价订单沿用旧输入。折扣按应付万分比四舍五入到分，整行优惠按累计原价比例分摊。按件退款以原行净额按累计退回件数取整求差，组内退清才退运费。每笔实收净商品款满 100 分积 1 点，核实退款后重算。已使用的券不因退款恢复。新订单金额不能用不识别优惠的旧版服务核算。

[0014](migrations/versions/qihe_0014_previews.py) 签发的预览限本店当前装修修订号，最多有效五分钟。签发者登出、停用、撤权或草稿更新后禁止再次读取。预览码只在请求体传递，数据库存放摘要和密文，截图、监控和审计中均不得记录原码。

- **按件退货**　[核价入口](qihe/services/return_amounts.py)按原单成交价计算。每个配送组在退清最后一件时一次性返还原组运费。零件数是服务内部的整退标志，客户端整退省略 `returnQuantity`。部分退回后仅允许按剩余件数继续申请，工单未结不允许另一笔。核实前按原退款号补查，本次工单以 `refundVerified` 确认，已退累计以订单 `refundedCents` 为准。未退清保留 `SUCCESS` 及发货记录。
- **商品图**　商家 `EDIT` 权限可分页、上传或停用本店商品图。上传使用带固定长度的 JSON，网关需容纳 1,048,576 字符及字段开销。只能发送商品静物图，禁止上传证件、处方和客户资料。[解码](qihe/services/image_processing.py)在独立线程中核对 768 KiB 内的 JPEG、PNG 单帧原件，单边最多 4,096，总像素不超过 8,388,608。保存最长边 640、最多 24 KiB 的重新编码 JPEG，原图和元数据不入库。素材键为 `img_` 加 32 位随机十六进制，客户端只按固定 JPEG 媒体类型显示。草稿、归档和已发布商品仍引用时不能停用。外部对象存储和 CDN 留待复核。
- **站内通知**　两项渠道默认关闭，`updateNotifications` 同时提交修订号和两项明确选择。仅本机演示和隔离测试使用[离线替身](qihe/platform/notices.py)，不读取配送电话，不调用真实发送接口。正式环境关闭新增渠道授权，站内中性事件保留。发货、核实退款、召回和服务事件与原动作同事务登记。同一来源不再新增。失败重试先查当前授权，只补待处理及失败渠道，已撤回时转为关闭。
- **经营复核**　买家 `getVoucher` 需要本店本人已核实的原单，私密组另核声明。凭证基于建单资料、原成交行和实际出库流水，不是税务发票。商家 `SERVICE` 可查原单、跟进召回或重试通知，药学登记另需 `SETTINGS`、经营范围有效、药师在岗及已购非处方药。仅记录实际发生的服务和处置，备注不要包含联系方式。处置完结后不得回写为未联系。退回实物和资金核实仍各走原流程。

在 `backend/v2` 运行 `python -X utf8 -m pytest -q tests/test_partial_returns.py tests/test_artwork.py tests/test_care.py tests/test_order_migration.py --tb=short --show-capture=no` 可复查这些边界。测试使用本机 PostgreSQL、Redis 及离线微信替身，不能代表真实支付、平台订阅授权或短信送达。

### 版本和兼容

[qihe_0005](migrations/versions/qihe_0005_shop_teams_and_catalog.py) 仅将栖和、松屿两家原演示店的既有 `operator` 设为店主，历史未知管理员保留空岗位、拒绝登录。旧店缺分项期限时沿用总期限。[qihe_0006](migrations/versions/qihe_0006_freight_returns_and_books.py) 为运费、订单调整、实收、台账、日账核对增加独立字段及表。无法核实的历史退款确认时间保持为空，另行人工核实。[qihe_0007](migrations/versions/qihe_0007_store_pages.py) 新增按店保存草稿、当前首页和上一版快照的 `store_pages` 表，旧店不回填。以上迁移均只向前，回退需要在独立副本核实数据库和应用兼容性。`/health` 与 `/ready` 均核对本版数据库及 Redis，失败不返回连接细节。

HTTP 以共享 OpenAPI 为准。历史 `AdminSku.weightGrams`、`OrderLine.weightGrams` 和 `OrderLine.returnPolicy` 无依据时序列化省略，不输出 `null`。`OrderChange.address` 仅改址时必填，其他动作必须省略，显式 `null` 会被业务校验拒绝。核账 `entries` 允许空数组，表示渠道当日无记录。动态生成的 Pydantic 模型与共享文档在这些可省略字段的表达上略有差异，真实响应由 HTTP 测试按共享契约逐项验证。


### Plan 41 前两批本机复验记录

使用本机 PostgreSQL 独立测试命名空间和 Redis，微信登录及资金使用测试替身。仅在测试实例执行建表和版本升级，未迁移演示库、连接正式商户或发布。下面的检查从 `backend/v2` 执行，需先使用前述本地工具环境。

```powershell
python -m ruff check .
python -m ruff format --check .
python -m mypy .
python -m pytest -q --cov=qihe --cov-report=term-missing --show-capture=no --tb=short
python -m coverage report --precision=2
```

本轮对同一版服务先运行当时全部 74 项，随后增加 [交易完整性回归](tests/test_trade_integrity.py) 并单独追加运行 3 项，均通过，联合覆盖率 98.29%（含分支）。后续全量命令也会收集单机部署与上报测试。仅复查实收异常回滚、在途或异常款改址拦截及缺失批次拒绝记账，可运行 `python -m pytest -q tests/test_trade_integrity.py --show-capture=no --tb=short`。这些结果仅验证本地服务端，微信真机、真实账单与商户联调需独立验收。

### 微信体验版装修预览图

运营人员先为本店已保存的页面签发预览授权，再由原登录会话请求 `getPreviewWechatCode`。当前门店须绑定已配置的微信应用和商户，权限、修订和有效期在取图前后分别核实。小程序路径固定为 `service/preview/index`，只请求体验版。图像沿用授权原有期限，不应转存、贴入日志或对外分享。

本机演示模式取图返回 403，仍可手动输入短时场景码。使用 `python -m pytest -q tests/test_preview_image.py tests/test_previews.py tests/test_wechat_protocol.py --tb=short --show-capture=no` 验证回环服务与离线协议，包括取图期间撤销。真实微信扫码、体验版本和 AppID 的授权须单独核对。

### Plan 41 单机演练

[单机演练手册](ops/README.md)说明本机开发、独立演练、拟正式预检的入口，以及备份、独立恢复、回退和停用操作。工作站默认 `HOST` 的 `python -m tools.local serve` 仍用 8110。对外微信配置只能进入单独的 `RELEASE`，本次以合成资料预检，未启动正式实例。

本机 `DRILL` 在 18142 独立映射，离线构建两个同版本兼容镜像，实测从 `r5` 切换到 `r6` 后回到 `r5`。单独停止应用时 `ready` 拒绝，`rollback` 恢复最近成功的 `r5`。手动备份及重启定时备份服务触发的自动备份都恢复到各自新库。对照 24 张表（含迁移版本）、183 项索引与约束定义，2 笔原单、3 件占用及解密地址均一致。没有等待完整 24 小时间隔，也未做异地恢复、公开域名、微信真机、真实商户或正式告警验证。

本轮本机服务端回归先运行 83 项，随后加入 6 项编排测试并重跑 4 项配置测试，共 89 项不同测试通过，`qihe` 语句及分支联合覆盖率 98.41%。上述全量命令可以一次收集全部测试。
