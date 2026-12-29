/**
 * 通过包名检查消费者实际获得的声明。预期报错的调用只能参与类型检查，不会发请求。
 * 若生成器放宽约束，TypeScript 会把不再触发错误的 @ts-expect-error 判为测试失败。
 */
import {
  routes,
  type ApiBody,
  type ApiClient,
  type ApiData,
  type ApiError,
  type ApiRequest,
  type ApiResponse,
  type CartResponse,
  type ClientOperation,
  type Department,
  type Envelope,
  type OperationId,
  type OrderStatus,
  type PaymentResponse,
  type Permission,
  type ProductsResponse,
  type ReturnReceiptResponse,
  type StaffRole,
  type WechatPaymentArgs,
  type operations,
  type paths,
} from '@liteshop/shared-types';

/** 双向可赋值检查能发现额外状态、遗漏分支以及被放宽成普通字符串的联合。 */
type Same<A, B> = [A, B] extends [B, A] ? true : false;
/** 只允许字面量 true 编译通过，保证每个失败分支都能中断校验。 */
type Assert<Condition extends true> = Condition;

// 所有路由都必须有对应的操作和 HTTP 方法，同路径 GET / POST 不得覆盖彼此。
type RouteMap = typeof routes;
type RouteChecks = {
  [K in OperationId]: Same<
    paths[RouteMap[K]['path']][Lowercase<RouteMap[K]['method']>],
    operations[K]
  >
};
type CheckOperationIds = Assert<Same<keyof RouteMap, OperationId>>;
type CheckEveryRoute = Assert<Same<RouteChecks[OperationId], true>>;
// 业务请求与通知应答各自独立，无正文时也不能因为多操作合并而产生可写字段。
type CheckClients = Assert<Same<ClientOperation, Exclude<OperationId, 'wechatCallback'>>>;
type CheckVoids = Assert<Same<ApiBody<'getOrder' | 'confirmReceipt'>, never>>;

// 所有业务响应必须符合通用信封，错误独立保留。金额保留整数分 number，时间在网络层保持字符串。
type ResponseChecks = {
  [K in ClientOperation]: Same<ApiResponse<K>, Envelope<ApiData<K>>>
    | Same<operations[K]['responses']['default']['content']['application/json'], ApiError>
};
type CheckResponses = Assert<Same<ResponseChecks[ClientOperation], true>>;
// 微信参数必须可空，待支付和支付完成的状态不能丢失，商品范围只允许已声明的类别。
type CheckPayment = Assert<Same<PaymentResponse['wechat'], WechatPaymentArgs | null>>;
type CheckOrder = Assert<Same<ApiData<'getOrder'>['status'], OrderStatus>>;
type CheckPrice = Assert<Same<ApiData<'getOrder'>['totalCents'], number>>;
type CheckDate = Assert<Same<ApiData<'getOrder'>['createdAt'], string>>;
type CheckDepartment = Assert<Same<Department, 'DAILY' | 'PRIVATE' | 'OTC'>>;

// 门店授权中保留全部岗位，员工写入仅允许分配普通岗位。权限清单不能退化为任意字符串。
type CheckPosition = Assert<Same<ApiData<'getAccess'>['position'], StaffRole>>;
type CheckPermissions = Assert<Same<ApiData<'getAccess'>['permissions'], Permission[]>>;
type CheckNewStaff = Assert<Same<ApiBody<'createStaff'>['position'], Exclude<StaffRole, 'OWNER'>>>;
type CheckStaffChange = Assert<Same<ApiBody<'updateStaff'>['position'], Exclude<StaffRole, 'OWNER'>>>;
// 旧工单可以缺少验收信息，未验收可返回 null。差异金额缺失的一侧也不能折算成零元。
type CheckInspection = Assert<Same<
  ApiData<'getOrder'>['tickets'][number]['inspection'], ReturnReceiptResponse | null | undefined
>>;
type CheckLocalAmount = Assert<Same<ApiData<'getStatement'>['differences'][number]['localCents'], number | null>>;
type CheckChannelAmount = Assert<Same<ApiData<'compareStatement'>['differences'][number]['channelCents'], number | null>>;

// 通过统一函数推断分页查询和写操作的返回值。声明的业务意图标识只作类型样例。
declare const request: ApiClient;
declare const requestId: string;
// 旧端首次检索不带图片键。新端刷新日用品时可提供当前页已验证的键，返回类型保持一致。
const list: Promise<ProductsResponse> = request('listProducts', { query: { department: 'DAILY', page: 1 } });
const knownImages = 'img_0123456789abcdef0123456789abcdef';
const refreshed: Promise<ProductsResponse> = request('listProducts', { query: { department: 'DAILY', page: 1, knownImages } });
// @ts-expect-error 图片键用逗号连接成一个查询值，不能将数组交给请求层自行序列化。
request('listProducts', { query: { knownImages: [knownImages] } });
const cart: Promise<CartResponse> = request('setCartItem', {
  header: { 'X-Request-Id': requestId },
  path: { skuId: 'example' },
  body: { mode: 'ADD', quantity: 1 },
});
const shop: ApiRequest<'getShop'> = {};
request('getShop', shop);

// @ts-expect-error 商品详情必须携带 productId 路径段。
request('getProduct', {});
// @ts-expect-error 购物车写入不能遗漏 X-Request-Id。
request('setCartItem', { path: { skuId: 'example' }, body: { mode: 'SET', quantity: 2 } });
// @ts-expect-error 仅声明已确认，不能用 false 尝试换取凭证。
request('confirmAge', { header: { 'X-Request-Id': requestId }, body: { confirmed: false } });
// @ts-expect-error 只读查询不接受请求正文。
request('getShop', { body: {} });
// @ts-expect-error 订单状态与工单状态不能互换。
request('listOrders', { query: { status: 'OPEN' } });
// @ts-expect-error 创建订单的必填正文不能忽略。
request('createOrder', { header: { 'X-Request-Id': requestId } });
// @ts-expect-error 客户端不发送微信支付回调。
request('wechatCallback', {});
