# 栖和独立后端

从本目录 `backend/v2` 执行所有命令。入口是 [qihe/main.py](qihe/main.py) 的 `create_app`，业务契约见 [OpenAPI](../../docs/api-contracts/v2/openapi.yaml) 和 [联调约定](../../docs/api-contracts/v2/README.md)。本工程只供本机开发验收。样例店铺、审核资料、商品和物流均为虚构，不能用于真实经营。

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
| Redis | `127.0.0.1:56380`，演示前缀 `qihe:v2:demo:`，测试前缀包含随机 schema，独立卷 `qihe_v2_redis_7` |
| 环境 | [配置入口](qihe/core/config.py) 只读取本目录 `.env`，不向上搜索，不从外部 URL 选择数据库 |
| 迁移 | `alembic.ini` 只声明本目录迁移路径和 Ruff 生成后格式化钩子。连接仅由 [迁移入口](migrations/env.py) 提供。Windows 的 Alembic 按系统编码读取 ini，因此这里用中文解释其 ASCII 配置 |

启动检查失败后先用 `docker compose -p qihe-v2 ps` 确认端口与健康状态。修复本机配置后可重复执行 `prepare`。已有门店的订单、库存、登录口令和营业开关不会被重置。若丢失 `.env`，应恢复与已有数据卷匹配的配置和字段密钥，不能靠重新生成口令解密历史数据。仅停用依赖可运行 `docker compose -p qihe-v2 stop`，保留全部数据卷。迁移仅新增表和索引，禁止自动向下删表。需要回退时先人工复核，并在隔离副本中验证备份恢复。

## 示例身份与联调

| `X-Shop-Code` | 店名 | 初始经营开关 | 运营员 | 本地密码所在变量 |
|---|---|---|---|---|
| `qihe`，默认 | 栖和 | 两类开启、药师在岗 | `operator` | `QIHE_ADMIN_PASSWORD` |
| `songyu` | 松屿 | 两类关闭、药师离岗 | `operator` | `SONGYU_ADMIN_PASSWORD` |

在本机编辑器打开 `backend/v2/.env`，按对应变量取值。不要在聊天、脚本、截图或日志中打印密钥和口令。`.env.example` 只列变量名。管理员密码只在初次导入时生成 bcrypt 校验值，改动环境文件不会修改已存在的管理员。

1. 商家登录使用 `POST /admin/sessions`，传 `username` 和 `password`。买家 `POST /sessions` 在 `LOCAL` 模式传 `mode` 与本设备随机的 `code`，同店复用同一设备码可找回原演示订单。设备码在演示中等同登录依据，请勿共享。`WECHAT` 只接收原生登录换取的一次性凭据。
2. 买家与运营员使用各自的 `Authorization: Bearer …`，有效期两小时。注销通过 `DELETE /sessions/current` 即时作废会话。不提供无感续期，失效后重新登录并核对原操作。
3. 普通写请求带唯一 `X-Request-Id` UUID。断网重试保留原标识与内容，变更参数重新生成。同店、主体和操作下的标识冲突返回 409。回执保存内容摘要和资源引用，每次重读最新授权与状态。平台通知只按原始报文和商户交易身份核实。
4. 专区通过 `POST /age-confirmations` 主动提交 `confirmed=true`。登录后同时带授权头，拿到的 `agePass` 只放内存，使用时带 `X-Age-Pass`。游客凭据第一次随已登录会话使用后绑定该会话。声明 20 分钟有效，经营版本变化后立即失效。关闭类目后仅已登录买家可声明以查看本人历史订单与售后，新浏览、下单和履约仍被阻断。声明不具备实名证明效力。
5. `POST /quotes` 的有效期为 10 分钟。按商品累计多规格购买上限，本地日用品、私密商品、OTC 分别限 20、6、2 件。按组运费分别为 600、800、1000 分。青海、西藏、新疆普通组每组加 800 分，药品不配送到这三个地区。演示只识别大陆省级行政区域简称或全称。报价和提交地址的省份字符串需一致。库存按东八区日期判断，30 天内到期与召回批次全部排除。
6. `POST /orders` 原子消费报价、按效期锁定批次并按需扣减购物车选中数量。未付款有效期 30 分钟。`POST /orders/{orderId}/payments` 先持久化支付尝试。仅本机环境提供 `POST /local/payments/{paymentId}/results`，`SUCCESS` 入账，`CANCEL` 结束本次尝试后允许重新支付，`PENDING` 留待 `payment-checks` 核实。未选择任何模拟结果就查单时，本机按未支付关闭本次尝试。
7. 收款后按履约组各提供一份物流，一次出库同时扣减在库和锁定量。`shipping-checks` 只查证或补传物流。取消只释放本单占用。售后按订单行受理，`REFUND` 只对未发货的整单原路退。质量投诉不因拆封、召回或停业而屏蔽。
8. 启动 API 时每 30 秒扫描超时订单、未决退款和待同步物流。单独执行 `& $py -m tools.local expire` 只处理一轮演示库，不清理历史订单。渠道未确认关闭时保留占用。已取消单收到可唯一归属的迟到款，会持久化自动退款事件并按原编号核实，原单维持取消且不再释放库存。多笔冲突或无法明确归属的资金异常保留记录并冻结自动履约，需人工核对。

## 代码入口与微信边界

- [身份](qihe/services/identity.py)、[店铺范围](qihe/services/shops.py)、[目录](qihe/services/catalog.py) 与 [订单复核](qihe/services/order_views.py) 共用服务端权限。订单摘要无商品名和地址。地址、订单配送快照、工单、召回原因和微信身份字段由 `QIHE_FIELD_KEY` 加密。
- [工作单元](qihe/services/context.py) 统一管理事务。支付、退款和发货在平台调用前落库并释放数据库锁，Redis 短租约防止同时提交。回到事务后重新锁定订单、核对身份和终态。同一订单的最终资金处理见 [收款](qihe/services/settlement.py) 和 [退款](qihe/services/refunds.py)。
- [微信支付](qihe/platform/wechat.py) 使用 `wechatpayv3[async]==2.0.4` 的 `AsyncWeChatPay` 和微信公钥模式。该第三方 SDK 没有公开的传输钩子配置，当前适配层只在固定版本的 HTTP 客户端上加路径、公钥 ID 和时间校验。升级时复跑协议用例，核对 SDK 的客户端入口及验签行为。`WECHAT` 模式要求 `.env.example` 中所有 `WX_*` 变量齐备，商户 PKCS#8 私钥与微信公钥正文只通过私密配置提供。缺少凭据时启动失败，演示门店不能被真实渠道受理。
- [小程序接口](qihe/platform/mini_program.py) 负责登录、发货和确认收货查询。顺丰只传收件电话掩码末四位，其他物流不传。核对原商户、交易流水、付款人、全部包裹与完成标记，状态 3、4 才确认已收货。状态 6 不能作为已收货依据。微信客户端取消后查到 `NOTPAY` 才可手动重用原支付单号，`USERPAYING` 或未决状态继续查证。
- 此版本只含本机运行配置及离线微信验证。商户开户、经营资质、真实发货公司编码、正式 AppID 权限、微信回调公网入口、商户资金与真实设备均未联调。不要把本机映射、演示数据和口令带入正式环境。

## 验证

```powershell
# 从 backend/v2 执行。依赖容器须已健康，测试自行创建专库和独立 schema。
& $py -m ruff check .
& $py -m ruff format . --check
& $py -m mypy .
& $py -m alembic check
uv pip check --python $py
& $py -m pytest -v --cov=qihe --cov-report=term-missing
```

`pyproject.toml` 在本工程内开启严格类型检查、分支覆盖，并跟踪 SQLAlchemy 使用的 greenlet。`tests/test_contract.py` 核实实际注册的方法、路径与操作标识，并用临时回环端口启动 Uvicorn。`tests/client.py` 根据契约校验业务响应。`tests/test_transactions.py` 通过真实并发和库存快照核实锁定、回滚与退出。`tests/test_wechat_flow.py` 使用内存渠道固定竞态时序。`tests/test_wechat_protocol.py` 使用真实 SDK、当次临时密钥和拦截的 HTTP 传输，整个流程不访问微信。
