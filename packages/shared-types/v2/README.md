# 栖和 v2 接口类型

移动商城和运营后台分别在自己的 `package.json` 中使用 `"@liteshop/shared-types": "link:../../shared-types/v2"`。本目录的 `pnpm-workspace.yaml` 只包含当前包，独立锁定生成工具。保留 `generated/` 并与契约一同审阅，应用可直接引用，无需先安装生成器。

## 在请求层使用

`index.d.ts` 导出 [OpenAPI](../../../docs/api-contracts/v2/openapi.yaml) 的全部具名模型、`paths`、`operations`、`components` 和按操作名索引的工具类型。业务枚举使用字符串联合。根入口运行时只有普通 ESM 路由表与相对前缀，不引入网络库、浏览器、微信或旧应用依赖。

```ts
import {
  API_BASE, routes,
  type ApiClient, type ApiRequest, type ApiResponse, type ApiData,
} from '@liteshop/shared-types';

/** 示例接入宿主的统一请求函数。推断结果为 Promise<CartResponse>，同一加购意图重试沿用 requestId。 */
export function addOne(request: ApiClient, skuId: string, requestId: string) {
  return request('setCartItem', {
    path: { skuId },
    header: { 'X-Request-Id': requestId },
    body: { mode: 'ADD', quantity: 1 },
  });
}

/** 演示请求层按键读取商品详情配置，路径参数必须按单个路径段编码。 */
export function productTarget(options: ApiRequest<'getProduct'>) {
  const { method, path, bearer } = routes.getProduct;
  const url = API_BASE + path.replace('{productId}', encodeURIComponent(options.path.productId));
  return { method, url, bearer };
}

/** 宿主已验证 HTTP 状态和响应结构后解包。错误分支使用 ApiError。 */
export function productData(response: ApiResponse<'getProduct'>): ApiData<'getProduct'> {
  return response.data;
}
```

- `ApiClient` 是宿主请求函数的类型。实现位于各应用的请求层，通过 `routes[operation]` 读取 `method`、`path` 和 `bearer`，分别交给 Taro 或 Web 适配器。`API_BASE` 为 `/api/v2`，与宿主提供的本机来源只拼接一次。
- `ApiRequest<K>` 包含契约允许的 `path`、`query`、`header` 和 `body`。`ApiBody<K>` 仅取 JSON 正文，不接收正文时为 `never`。Bearer、店铺和专区声明由宿主按权限附加，写入必须携带契约要求的 `X-Request-Id`。
- `ApiResponse<K>` 为成功信封，`ApiData<K>` 为解包后的数据。泛型传输层可使用 `Envelope<T>`。非 2xx 处理 `ApiError`。`ClientOperation` 仅列业务 JSON 接口，平台通知 `wechatCallback` 只在完整 `OperationId` 和原始契约中使用。
- 类型不会校验网络输入、数值范围或权限。金额为整数分，时间为带时区的 ISO 8601 字符串。授权与重试按[业务约束](../../../docs/api-contracts/v2/README.md)执行。

## v2.8.0 微信体验版预览图

仅新增运营端读取操作 `getPreviewWechatCode` 和 `PreviewImageResponse`。原签发人登录本店后使用 `path.previewId` 查询，场景码不进入路径或查询串。原有签发、手输和撤销流程不要求读取图片。

`imageData` 只含 JPEG 的 Base64，不带 URL 前缀。图片沿用原授权的 `expiresAt`，只在当前窗口展示。到期、撤销、关闭或切店后应清除，不写入持久缓存、日志或布局。见[请求类型用例](tests/benefits.ts)和[授权及响应断言](tests/routes.test.mjs)。

## v2.7.0 会员活动与限时预览

新增 8 个操作和 10 个模型。运营台管理本店活动和草稿预览，买家登录后使用会员接口。预览短码只随 `openStorePreview` 的正文提交，返回本店首页布局，不包含草稿列表和内部名称。有效期和撤销状态由服务端核验。

报价与下单的 `campaignId` 可选，选择活动后两次请求传相同编号。旧端不选择活动仍按原价交易。报价和原单行的 `discountCents` 可以缺失，不能把客户端计算值提交为优惠金额。详见[类型用例](tests/benefits.ts)。

## v2.6.0 商城组件、采购与利润

`package.json` 同步独立契约的次版本。根入口重导出全部生成模型与操作，布局子路径沿用 `StoreBlock` 联合。原五类组件及缺少 `artworks` 的旧快照仍可读取。旧客户端遇到不认识的新组件应回退，支持新版的编辑器上线后再使用扩展组件。

- 分类导航、领券和搜索各最多一个。商品横滑与网格合计最多三个。本店图库广告最多三个，仅引用受控图键。发布前由服务端核对本店日用品图，渲染端只用同一快照的有效日用品图片，不从键拼接外链。
- 公告限 80 个码点，格式化文字限 360 个码点，只允许纯文本与预设的对齐和强调方式。布局导入裁掉首尾空白，拒绝空内容、尖括号、控制符和链接。详见[布局用例](tests/layout.test.mjs)。
- 采购、仓库与调拨按修订或预期库存核对，业务写入携带防重标识。利润报表中未核实的成本、物流支出和利润可为 null，不能将其视为零。字段及权限边界见[财务与供应链类型用例](tests/supply.ts)和[操作表测试](tests/routes.test.mjs)。

## v2.5.0 日用品列表图片复用

`package.json` 与 [v2 契约](../../../docs/api-contracts/v2/openapi.yaml)同步。仅为 `listProducts` 增加可选查询参数 `knownImages`，操作与模型数量不变。旧调用省略该项仍按原规则返回商品图。仅在当前页仍持有已验证的日用品上传图时，才把这些键用英文逗号连接为单个字符串，最多 12 个。无图时省略参数。受限类目图片键不得提交。

服务端仍核对商品可见性。命中的日用品行可返回空 `imageData`，宿主仅按该行返回的 `imageKey` 在当前查询内取图。切店、退出和切换查询时不沿用旧页图片。类型示例见[消费用例](tests/client.ts)。

## v2.4.0 门店经营与按件退回

[v2.4 契约](../../../docs/api-contracts/v2/README.md#v24-门店经营与按件退回)兼容扩展后共 114 个具名模型、71 个操作。新增操作均需登录，客户端不应因此扩大匿名读取范围。类型示例见[经营服务用例](tests/care.ts)。

- 上传 `uploadArtwork` 必须传类目、实际 MIME 和裸 Base64。`listArtworks` 按店铺与类目选图，`archiveArtwork` 按路径中的图片键停用。商品上的 `imageData` 可缺省。装修区块仍使用原有随包图片。
- `getNotifications` 与 `updateNotifications` 分别读取、修改本店授权。两渠道独立记状态，`SIMULATED` 只表示本机模拟。买家在 `getVoucher` 读取自己的销售凭证，私密原单须携带专区声明。商家通过 `getOrderCare`、`recordOrderCare` 核对本单服务及召回进度。
- `createTicket` 省略 `returnQuantity` 时保留整退语义。按件退回时服务端核算本次 `refundCents`，并以 `refundVerified` 标明该工单是否已核实退款。原单 `refundedCents` 为累计已核实的整数分。历史工单与订单可缺少这些字段，不能将缺省视为已核实。

## v2.3.0 商城首页

v2.3 共 102 个具名模型、63 个操作。新增的 `getStorePages` 和 `updateStorePages` 要求运营身份与本店经营设置权限，写入需携带当前装修修订号及防重标识。访客只使用 `getShop` 的可选 `home`，缺失或为 `null` 时继续显示固定首页。完整字段与发布规则见 [v2.3 约定](../../../docs/api-contracts/v2/README.md#v23-商城首页装修)。

编辑器沿用 `@liteshop/shared-types/layout` 导入 `StoreBanner`、`StoreBlock` 和 `StoreLayout`。该子路径与包根入口均重导出同一份 OpenAPI 生成类型，保留布局文件导入导出的字段和语义。

`package.json` 通过独立子路径 `@liteshop/shared-types/layout` 导出纯 JavaScript 的 `migrateComponent` 和 `migrateLayout`，声明见 [layout.d.ts](layout.d.ts)，根入口仍只提供原有运行时路由和前缀。两端都应在渲染前对 JSON 配置执行校验。版本 1 只接受已编译的五类组件，未来新增版本需保留旧版校验并追加向前迁移。任何非法区块都使整页返回 `null`，避免不兼容布局被删减后覆盖原稿。正常结果是独立副本。空数组和纯空白布局可用于草稿，不能发布。消费示例见 [类型用例](tests/layout.ts)，组件数量、编号和动作规则见 [运行时用例](tests/layout.test.mjs)。

## v2.2.0 兼容说明

与 v2.0 相比，v2.1 和 v2.2 累计增加 22 个运营操作。v2.2 契约共 61 个操作（含微信通知）和 95 个具名模型。原接口补充的字段可选，旧客户端仍可按原参数调用。使用新增能力前先确认服务端版本。

- 运营台登录后调用 `getAccess`，用本店的 `permissions` 决定可见入口。未能取得权限时仅提供重试与退出。员工写入的 `position` 排除店主，密码只用于提交。门店档案与营业开关共用修订号，未授权类目的截止时间可显式传 `null`。
- 新规格必须提交单件含包装重量（克）和预警件数。历史规格没有重量时保留缺失状态。买家侧展示分组使用 `categories`，旧响应可退回原大类。内部归档筛选和库存预警只在运营端开放。
- 同批退回商品可按封签状态与去向拆行，每行明确填写 `restock`。验收结果见工单的 `inspection`，资金进度另查原单。旧订单可以缺少重量、退换条款和验收记录。
- 对账按本店记账日 `day`（`YYYY-MM-DD`）提交完整清单。收款和退款用 `kind` 区分，金额均为正整数分。差异中缺失的一侧为 `null`。TypeScript 将整数映射为 `number`，运行时仍需检查整数和取值范围。

## 生成和校验

在本目录使用 Node 22 与 pnpm 9.15.0。`package.json` 固定 `openapi-typescript`、`yaml` 和 TypeScript 的开发版本，`tsconfig.json` 采用严格模式和 Bundler 解析，仅检查声明与消费示例，不输出测试代码。消费端使用 TypeScript 5.4 以上，`NoInfer` 使错误参数无法反向扩大操作名范围。

```powershell
# 用独立锁安装生成工具，先检查已存文件，防止构建覆盖过时产物。
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
# 契约变更后重新生成并运行类型检查，然后再次确认公开入口与路由。
pnpm build
pnpm test
```

`pnpm generate` 从本地契约生成 `generated/openapi.d.ts` 和 `generated/routes.{js,d.ts}`。`pnpm check` 在内存中重新生成并逐文件比对，只忽略 CRLF 差异。模型文件记录解析后契约的 SHA-256，数值范围等不改变 TS 类型的修订也会触发检查。文件缺失、声明过时、重复操作名或不支持的鉴权方案均使命令失败。

`pnpm test` 依次执行只读检查、`pnpm typecheck` 与 Node 测试。类型用例覆盖路径、请求头、请求体、状态联合、可空字段和返回映射，运行时测试对照契约检查路由、写入防重及通知边界。
