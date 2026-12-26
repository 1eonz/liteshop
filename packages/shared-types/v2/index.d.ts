/**
 * 移动端与后台的 v2 公共入口。命名 DTO、路径及参数来自同一 OpenAPI。
 * 仅路由和前缀具有运行时值，类型通过 import type 使用，避免打包工具和契约正文。
 */
import type { operations } from './generated/openapi.js';

export type * from './generated/openapi.js';
export { API_BASE, routes } from './generated/routes.js';

/** 全量 operationId，用于协议核对，包含微信平台发给服务端的通知。 */
export type OperationId = keyof operations;

/** 仅开放返回 JSON 成功体的业务操作。微信回调按平台协议独立应答。 */
export type ClientOperation = {
  [K in OperationId]: operations[K]['responses'][200] extends {
    content: { 'application/json': unknown }
  } ? K : never
}[OperationId];

/** 业务操作的完整成功响应。非 2xx 响应单独使用 ApiError，避免将失败误判成空数据。 */
export type ApiResponse<K extends ClientOperation> =
  operations[K]['responses'][200]['content']['application/json'];

/** 请求层解包后交给页面的业务数据，包含原契约字段的可空约束与整数分金额。 */
export type ApiData<K extends ClientOperation> = ApiResponse<K>['data'];

/** 供通用传输层包装任意业务数据。成功码、信息、追踪号始终从契约推导。 */
export type Envelope<T> = Omit<ApiResponse<ClientOperation>, 'data'> & { data: T };

/** 移除可选请求体的 undefined，无正文的查询、删除、收货等操作会得到 never。 */
export type ApiBody<K extends OperationId> =
  NonNullable<operations[K]['requestBody']>['content']['application/json'];

/** 仅允许有正文的操作携带 body，其余操作连空对象也不应发送。 */
type BodyOptions<K extends OperationId> = [ApiBody<K>] extends [never]
  ? { body?: never }
  : { body: ApiBody<K> };

/**
 * 保留 OpenAPI 的 path、query、header 及其必填性，另将 JSON 正文命名为 body。
 * 以每个操作为单位组合参数，避免多个操作共用一组泛型时把路径和正文交叉配对。
 * Bearer 通过 routes[K].bearer 指示，由适配层注入。写请求必须由调用方提供幂等标识。
 */
export type ApiRequest<K extends OperationId> = K extends OperationId
  ? operations[K]['parameters'] & BodyOptions<K>
  : never;

/** 适用于返回已解包业务数据的请求函数。只从操作名推断 K，防止错误参数反向放宽约束。 */
export type ApiClient = <K extends ClientOperation>(
  operation: K,
  options: ApiRequest<NoInfer<K>>,
) => Promise<ApiData<K>>;
