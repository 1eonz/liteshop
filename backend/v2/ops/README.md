# 单机演练手册

在 `backend/v2` 执行 [tools.release](../tools/release.py)。使用工程固定的 Python 3.12 环境、支持 `secrets.environment` 的 Docker Compose 和本地 Linux 容器引擎。本机已验证 Docker Engine 29.7.2、Compose 5.5.0。所有步骤在同一台机器串行执行，先检查当前操作的退出码，再执行下一步。脚本不会拉取、推送、替代旧标签、删除卷、执行数据库降级或自动发布。

## 运行范围

| 模式 | 资料位置 | 数据库及缓存 | 用途 |
|---|---|---|---|
| `HOST` | `backend/v2/.env` | 回环 55460、56380，沿用原来的演示库、测试库和按测试轮次的独立前缀 | 本机开发默认入口 `tools.local` 及离线微信测试。允许 `LOCAL`、`DISABLED` |
| `DRILL` | `<base>/qihe41-drill-<instance>/.env` | 独立 Compose 中的 `qihe_drill` 与 `qihe:v2:drill:` | 只使用合成资料。默认 `LOCAL`，明确选择 `DISABLED` 时不提供模拟支付 |
| `RELEASE` | `<base>/qihe41-release-<instance>/.env` | 单独 Compose 中的 `qihe_release` 与 `qihe:v2:release:` | 必须显式加 `--release`，只接受 `WECHAT`。本次只做离线预检，未启用正式渠道 |

默认 `--base E:/LiteShop/deployments`，可换成仓库外本机绝对目录。实例名以小写字母开头，共 1 至 24 个小写字母、数字或短横线。实例名决定 Compose 项目名与卷名，同机更换目录也必须使用新的实例名。保留原实例目录，内含唯一的密钥、镜像登记和切换记录。不要借用别的实例目录、复用同名项目或并发切换。

[Compose](compose.yaml) 使用 PostgreSQL 16 与 Redis 7。数据库和缓存只在项目内的 `postgres:5432` 与 `redis:6379` 提供服务，无宿主机端口映射。容器 API 以非特权用户运行，只读根目录，仅在本机 `127.0.0.1` 映射 18000 至 18999 中明确选择的端口。网关、微信审核与正式支付另行准备。不要把演练地址加入公网域名或真实商户通知配置。

## 从空白实例开始

`check-wheels` 只读取运行依赖清单与本机 wheel 目录，核对直接依赖的名称、固定版本、Linux 或通用平台标记及归档中的元数据文件是否存在。缺少候选包时返回非零，并一次列出待补版本。按提示在可信环境补齐后重跑。构建也会在访问 Docker 前执行该检查。传递依赖、CPU 架构、Python ABI、文件完整性和来源仍需另行核实。

本地应已有 `python:3.12-slim-bookworm`、`postgres:16-alpine`、`redis:7-alpine` 镜像。默认读 `E:/LiteShop/cache/plan41-wheelhouse` 的 Linux wheel，也可在 `build` 后使用 `--wheels` 指定经核对的离线目录。仅使用可信环境准备、留存和复核离线依赖和基础镜像。工具只从 [requirements.txt](../requirements.txt) 读取运行部分，轮子和构建工具不会随应用运行层交付。

```powershell
# 先只读验证原有开发环境。此命令不迁移、不连接数据库。
$py = 'E:/LiteShop/tools/python312/Scripts/python.exe'
& $py -m tools.release preflight --host

# 不需要 Docker、实例或密钥。若使用自备目录，检查和 build 均附加同一个 --wheels 参数。
& $py -m tools.release check-wheels
if ($LASTEXITCODE -ne 0) { throw '核对提示的包与版本，补齐离线依赖后重试' }

# 给本轮选取未用过的短名和回环端口。init 排他创建配置，此后重启不再执行 init。
$p = @('--instance','practice')
& $py -m tools.release @p init --port 18141
& $py -m tools.release @p preflight
& $py -m tools.release @p build r1
& $py -m tools.release @p start r1
& $py -m tools.release @p ready
```

第一次 `start` 在全新空库执行迁移，启动 API、定时补偿和独立备份服务。此时没有店主、买家、商品或测试单。用下面两条路径之一继续。

- 从空库自主建店时，用 `& $py -m tools.release @p open-shop --code east --name 东店 --owner owner01`。店号、店名和管理员账号需对应本次实例。运行中的应用容器复用 [open_shop](../tools/open_shop.py)，经交互终端隐藏输入并二次确认独立口令。拒绝重定向输入、重复店号、主体或清单冲突。新店的资质、类目、营业、药师、商品与库存按[经营维护说明](../README.md#自营多店与经营维护)单独登记。
- 需要自动验证原单时，使用另一套未开店的空白演练实例，按下方顺序进行。只有 `DRILL` 的 `LOCAL` 可运行 `seed`。重复导入保留既有店主、密码、商品和库存。样单工具只允许空订单表，验收过程中若发现部分订单存在，先核查明细。

```powershell
# 本机演练专用。在 API 就绪后建两家演示店，生成一笔已付和一笔待付订单。
& $py -m tools.release @p seed
& $py -m tests.release_sample @p

# 输出的是归档名。restore 只接受 archives 列出的本机归档标识，始终创建新库。
& $py -m tools.release @p backup
& $py -m tools.release @p archives
# 用上一步实际返回的归档名替换占位符。仅在没有业务写入、未触发超时取消时比较当前库。
& $py -m tools.release @p restore '<本轮归档名>' --compare

# 构建第二个同一数据库版本的新标签，切换后回退。每次必须看到目标标签和 ID 的 ready。
& $py -m tools.release @p build r2
& $py -m tools.release @p start r2
& $py -m tools.release @p ready
& $py -m tools.release @p rollback
& $py -m tools.release @p ready

# 停止本项目的 API、定时备份及其数据服务，保留全部卷、镜像和登记。可用 start r1 重启。
& $py -m tools.release @p stop
```

样单生成后最初应有 2 笔订单、3 件占用，超时补偿可能自动释放待付款的 1 件占用。两次本机标签只用于验证可兼容的脚本切换。正式版本仍需按实际发布候选镜像、数据库副本和真实状态迁移分别验收。

## 升级、备份及故障处理

1. [本地镜像登记](../tools/rollout/images.py)仅允许形如 `r1` 的标签。构建上下文使用显式清单，含运行源码、迁移、契约和必要工具，排除环境文件、测试、缓存和旧版。正式镜像不含演示种子。断网构建成功后排他登记镜像 ID。启动时同时核对镜像 ID、构建标签、环境和迁移版本，不能重新打标代替已验证的旧镜像。
2. [启动与回退](../tools/rollout/activation.py)仅允许首次空库或已知的 `qihe_0004`、`qihe_0005`、`qihe_0006`、`qihe_0007`、`qihe_0008`、`qihe_0009`、`qihe_0010`。检测到原库缺失、未登记表、多头、未知版本或清单漏店时停止。已有数据换版前，先准备业务停写窗口。脚本暂停本实例 HTTP 与补偿，备份并实际恢复到新库，核实一致后才允许必要的前向迁移。回退要求原库和目标镜像同为 `qihe_0010`。不会修改数据库版本，也不会覆盖原库。
3. [备份服务](archive.sh)启动立即运行一次，随后每 24 小时运行 `pg_dump -Fc`。每次独立目录，生成目录清单与 SHA-256 校验记录后才算完成。数据库、缓存和备份使用不同的实例卷。备份卷只允许备份服务写入，数据库服务只读挂载，API 不可访问。备份不含字段密钥、应用配置和 Redis 中的临时租约。归档包含交易和账号相关数据，按敏感数据保护，校验记录用于发现意外损坏。维护人需另行完成容量监测、访问审计、加密异地备份、密钥托管、留存清理和恢复演练。
4. [独立恢复](../tools/rollout/recovery.py)只允许从当前实例的完成归档创建 `qihe_restore_<随机标识>` 空库。先核验归档校验记录，再以 `pg_restore --single-transaction --exit-on-error` 导入并验证版本、订单归属、加密地址及占用。加上 `--compare` 才会对照同一时点原库，逐表比较数据、约束和索引。PostgreSQL 16 在恢复时会把枚举检查中的数组转换写成逐项转换，比较时只接受同一组选项和运算符的等价写法。备份后仍有写入时应去掉 `--compare`，按原交易依据单独核对增量。恢复副本永久留在同一实例，不会成为 API 的连接目标。
5. `ready` 只读取镜像、容器、归档服务健康状态、数据库版本和回环 `/ready`。API 的 `/health` 与 `/ready` 核验迁移末端、门店、PostgreSQL 和 Redis。成功后才登记本次切换。失败时先保留现场并核对配置、数据卷、备份及迁移。最近通过的镜像健康时 `rollback` 回到上一兼容标签。切换中断导致原镜像已停时，`rollback` 优先恢复最近通过的镜像，即使仅有一条成功记录。若仍不能验证兼容性，维持停写，按原始记录和独立副本人工复核。

## 拟正式配置的离线检查

维护人在仓库外创建 `<base>/qihe41-release-<instance>/.env`，不要使用 `init` 或复制演练配置。主机权限仅授予受信维护人和容器服务账号。Linux 下需保证只读挂载文件对容器 UID 10001 可读，禁止全员可读。只使用 [字段模板](../.env.example) 核对名称。不能输出完整配置、完整容器检查结果或数据库归档内容。不要将后端环境传给前端构建。

| 字段 | 必须核对的事实 |
|---|---|
| `QIHE_PROFILE`、`QIHE_MODE`、`QIHE_PORT` | 依次为 `RELEASE`、`WECHAT`、受控回环端口。不能带任何演示管理员口令 |
| `QIHE_DB_PASSWORD`、`QIHE_REDIS_PASSWORD`、`QIHE_SIGNING_KEY`、`QIHE_FIELD_KEY` | 独立保管。前三个为 32 至 128 位 URL 安全随机值，不含填充，字段密钥使用 Fernet 格式。不得丢失或随意更换 |
| `QIHE_API_ORIGIN`、`QIHE_WEB_ORIGINS` | 前者为单一 HTTPS 服务来源，后者是 1 到 4 个获准浏览器来源，英文逗号分隔。仅小写域名，禁止路径、端口、尾斜线、通配和回环。HTTPS 网关应保留原 Host 与微信回调签名及报文，禁止使用转发头更改准入条件。原生请求无 Origin 仍按业务会话鉴权 |
| `WX_APP_ID`、`WX_APP_SECRET`、`WX_MERCHANT_ID`、`WX_CERT_SERIAL` | 同一自营主体的小程序、专用密钥、直连商户与商户证书序列号。核对实际微信侧权限、经营范围和生效时间 |
| `WX_PRIVATE_KEY`、`WX_PUBLIC_KEY`、`WX_PUBLIC_KEY_ID`、`WX_API_V3_KEY` | 商户签名用私钥与微信支付验签公钥必须分开。使用 PEM 正文，按 dotenv 引号语法保留换行，微信公钥 ID 与 API v3 专用密钥单独核实 |
| `WX_NOTIFY_URL` | 必须与服务来源完全相同，后接 `/api/v2/payments/wechat/callback`，不能带其他字段 |
| `STOREFRONT_API_ORIGIN`、`STOREFRONT_APP_ID`、`STOREFRONT_MERCHANT_ID` | 从本次小程序正式构建的公开参数独立核对，三项分别与服务来源、应用和直连商户完全一致 |
| `STOREFRONT_SHOP_CODE`、`STOREFRONT_SHOPS`、`QIHE_APPROVED_ARTWORK` | 默认店必填。多店是包含默认店的不重复 `code`、`name` 数组，格式与[移动端](../../../packages/mobile-app/storefront/config/environment.ts)一致。未提供清单时只登记默认店。按店核准的素材键必须在清单内，未核准不开放展示 |

清单是用户返回原店查单、退款或投诉的入口。保持所有已开店号，即使已停业也不应直接移除。暂停新交易应通过原门店下架、关闭类目等业务动作执行。开店时核实店号，切换前对照原库，运行中就绪探针也会核实已开店号是否齐全。只允许新增经过批准的同主体门店，切换不能重新绑定历史订单和商户。

在有权限的隔离主机上，`& $py -m tools.release --release --instance <实例名> preflight` 只读取本地文件，不启动容器或调用微信。检查通过只说明资料格式一致，不能证明公钥归属、商户授权、正式 HTTPS 可达或账单结算。正式环境的其他命令也需逐次明确选择 `--release`。由授权人复核后手工执行，空库先完成前向迁移再用 `open-shop` 输入本店独立口令，无演示导入。正式支付、迁移、鉴权与发布审批按[项目要求](../../../AGENTS.md)执行。

## 脱敏错误上报

[错误发送器](../qihe/core/incidents.py)默认关闭。可选 `QIHE_SENTRY_DSN` 只接受根路径的 Sentry 项目 DSN，格式为协议、32 位十六进制摄取公钥、主机及数字项目编号。正式只允许 HTTPS，开发和演练仅允许当前网络命名空间内的 HTTP 回环接收器。收到 HTTP 5xx 或补偿失败时，最多排队 16 项，单次总时限 1 秒，不自动重试、不跟随重定向、不读取回执正文、不继承代理设置。只发送静态事件、请求 UUID、状态、时间和随机事件编号。禁止上报客户、地址、URL、凭据、异常原文、请求体及渠道报文。超时、队列满或接收端失败时仅本地记录固定事件。正式上报前核实数据出境、接收方、留存、告警和应急责任人。

本地单测入口为 `python -m pytest -q tests/test_release_profile.py tests/test_incidents.py tests/test_rollout.py --show-capture=no --tb=short`。覆盖合成微信预检、域名和清单、回环接收器错误与超时后恢复、镜像登记、迁移保护、回退和约束差异。微信真机、商户及正式 Sentry 平台均未连接。
