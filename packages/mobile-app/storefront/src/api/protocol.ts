/** 传输层纯逻辑，使用 v2 的操作表和响应模型。端内不拼写业务 URL，不回显原始上游报文。 */
import { API_BASE, routes, type ApiError, type ApiRequest, type ClientOperation, type Envelope } from '@liteshop/shared-types';
import { feedback } from '../words/feedback.ts';
import { addressWords } from '../words/address.ts';

/** 微信与 H5 共用的运行环境快照。只有已确认属于当前买家的 Bearer 才能传入。 */
export interface RequestScope {
  origin: string;
  shop: string;
  token?: string;
  agePass?: string;
  local: boolean;
  /** 正式 H5 只允许向构建时指定的门店发起公开读取，不能附带买家与声明身份。 */
  publicOnly: boolean;
}

/** 对外只展示可安全消费的业务错误。状态 0 表示网络或解包异常，写入可能已经被受理。 */
export class StoreError extends Error {
  readonly status: number;
  readonly field?: string;

  /** 丢弃原始响应、请求内容和调用方凭据。 */
  constructor(message: string, status = 0, field?: string) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

/** 未知平台异常不直接写入页面或日志。 */
export function errorText(error: unknown) {
  if (!(error instanceof StoreError)) return feedback.failed;
  // 报价服务拒绝无法识别的省级地区时，明确指出需要修正的字段，不回显收件资料。
  if (error.status === 422 && error.field === 'province') return addressWords.invalidProvince;
  return error.message;
}

/** 只有下列可选鉴权接口需要将访客声明与买家身份绑定。 */
const OPTIONAL_AUTH = new Set<ClientOperation>(['confirmAge', 'listProducts', 'getProduct']);
const NEED_PASS = new Set<ClientOperation>([
  'listProducts', 'getProduct', 'getCart', 'setCartItem', 'deleteCartItem', 'createQuote', 'createOrder',
  // 凭证包含完整成交行，沿用本人原单的声明。中性站内通知和渠道偏好不需要该凭据。
  'getOrder', 'getVoucher', 'startPayment', 'simulatePayment', 'cancelOrder', 'checkPayment', 'confirmReceipt', 'createTicket',
]);

/** 按操作名限制公开渠道，防止订单或地址等同样使用 GET 的接口被误放行。 */
const PUBLIC_READS = new Set<ClientOperation>(['getShop', 'listProducts', 'getProduct']);

/** 参数按单个路径段和查询项编码。鉴权头仅由当前会话决定，外部参数不能覆盖店铺与授权。 */
export function requestConfig<K extends ClientOperation>(key: K, input: ApiRequest<K>, scope: RequestScope) {
  const route = routes[key];
  if (scope.publicOnly) {
    const department = input.query && 'department' in input.query ? input.query.department : undefined;
    // 请求层独立拒绝写入及受限类目，避免未来新增页面或异常直链绕开 UI 限制。
    if (!PUBLIC_READS.has(key) || route.method !== 'GET' || input.body
      || (department !== undefined && department !== 'DAILY' && department !== 'OTC')) {
      throw new StoreError(feedback.unavailable);
    }
  }
  if (key === 'simulatePayment' && !scope.local) throw new StoreError(feedback.unavailable);
  if (route.bearer && !scope.token) throw new StoreError(feedback.loginAgain, 401);
  const path = route.path.replace(/\{(\w+)\}/g, (_, field: string) => {
    const value = Object.entries(input.path ?? {}).find(([name]) => field === name)?.[1];
    if (!value || value === '.' || value === '..') throw new StoreError(feedback.unavailable);
    return encodeURIComponent(value);
  });
  const query = Object.entries(input.query ?? {})
    .filter(([, value]) => value !== undefined && String(value) !== '')
    .map(([name, value]) => encodeURIComponent(name) + '=' + encodeURIComponent(String(value)))
    .join('&');
  const header: Record<string, string> = { 'X-Shop-Code': scope.shop, Accept: 'application/json' };
  if (input.body) header['Content-Type'] = 'application/json';
  if (!scope.publicOnly) {
    if (scope.token && (route.bearer || OPTIONAL_AUTH.has(key))) header.Authorization = 'Bearer ' + scope.token;
    if (scope.agePass && NEED_PASS.has(key)) header['X-Age-Pass'] = scope.agePass;
    if (input.header && 'X-Request-Id' in input.header) header['X-Request-Id'] = input.header['X-Request-Id'];
  }
  return {
    header, method: route.method, data: input.body,
    url: scope.origin + API_BASE + path + (query ? '?' + query : ''),
  };
}

/** 查验 HTTP 状态和业务信封；非 JSON、空对象或非零成功码一律当作失败。 */
export function unwrap<T>(status: number, body: Envelope<T> | ApiError | null): T {
  if (status === 401) throw new StoreError(feedback.loginAgain, 401);
  if (!body || typeof body !== 'object' || !body.requestId) throw new StoreError(feedback.failed, status);
  if (status < 200 || status >= 300 || body.code !== 0 || !body.data) {
    const message = 'i18nKey' in body && typeof body.message === 'string' ? body.message : feedback.failed;
    throw new StoreError(message, status, 'field' in body ? body.field : undefined);
  }
  return body.data;
}
