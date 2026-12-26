/** 唯一业务 HTTP 入口。使用 Taro.request 与按代次隔离的买家会话，页面只通过具名服务调用。 */
import Taro from '@tarojs/taro';
import type { ApiClient, ApiData, ApiError, ApiRequest, ClientOperation, Envelope } from '@liteshop/shared-types';
import { expireCredentials, signOut, useBuyer } from '../store/session';
import { feedback } from '../words/feedback';
import { requestConfig, StoreError, unwrap } from './protocol';

/** 读取可绑定 React Query 的取消信号。写入不主动取消，等待服务端结果或用户查验原操作。 */
export function createClient(signal?: AbortSignal): ApiClient {
  return function request<K extends ClientOperation>(operation: K, options: ApiRequest<NoInfer<K>>) {
    const current = useBuyer.getState();
    expireCredentials();
    if (current.scope !== useBuyer.getState().scope || signal?.aborted) {
      return Promise.reject(new StoreError(feedback.scopeChanged));
    }
    const config = requestConfig(operation, options, {
      // 正式 H5 始终只查构建配置的公开门店，身份头由协议层按同一渠道策略裁剪。
      origin: __API_ORIGIN__, shop: __PUBLIC_BROWSE_ONLY__ ? __SHOP_CODE__ : current.shop,
      publicOnly: __PUBLIC_BROWSE_ONLY__, token: current.session?.accessToken,
      agePass: current.pass?.agePass, local: __LOCAL_SIMULATION__,
    });
    const task = Taro.request<Envelope<ApiData<K>> | ApiError>({
      ...config, timeout: 15000, enableCache: false, enableHttp2: false,
    });
    // Taro H5 与微信提供同名 abort。个别低版本不支持时仍利用代次与信号忽略迟到结果。
    const abort = () => task.abort?.();
    signal?.addEventListener('abort', abort, { once: true });
    return task.then((response) => {
      const latest = useBuyer.getState();
      // 同一店的公开公示与买家身份无关，登录或声明切换不应误伤正在刷新的公开公示。
      const obsolete = operation === 'getShop' ? current.shop !== latest.shop : current.scope !== latest.scope;
      // 退出会先清理本地身份。这里只消费旧注销的确认结果，绝不允许旧响应清理新登录的买家会话。
      if (signal?.aborted || (obsolete && operation !== 'logout')) {
        throw new StoreError(feedback.scopeChanged);
      }
      if (response.statusCode === 401 && current.session && !obsolete) signOut();
      return unwrap<ApiData<K>>(response.statusCode, response.data);
    }, () => {
      throw new StoreError(feedback.network);
    }).finally(() => signal?.removeEventListener('abort', abort));
  };
}

export const write = createClient();

/** 按契约传入本次意图标识，保证同一写请求重试时不会创建第二份资源。 */
export function intentHeader(id: string) {
  return { 'X-Request-Id': id };
}
