/** 移动端的唯一请求缓存。页面隐藏或授权变化会集中过期，禁止持久化、自动重放和跨账号共享。 */
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    // 不让浏览器把写入排队到重新联网后再执行。网络不可用时直接展示失败，退出仍会清理本地。
    queries: { staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: false, networkMode: 'always' },
    mutations: { retry: 0, gcTime: 0, networkMode: 'always' },
  },
});

/** 定时仅核对当前展示的货架、商品、购物车或原单。地址簿随页面恢复重读，报价、支付等写入绝不在此重放。 */
const PERIODIC_READS = new Set(['products', 'product', 'cart', 'orders', 'order', 'quote-items']);

/** 页面启用查询时 React Query 已自动发起读取。恢复屏障只等待在途请求，不额外读取或取消它们。 */
export function waitForPageReads(scope: number) {
  return queryClient.refetchQueries({
    type: 'active', queryKey: ['buyer', scope], fetchStatus: 'fetching',
  }, { cancelRefetch: false });
}

/** 隐藏页面的观察者均为 disabled。限制查询代次与种类，防止重新唤醒旧店、旧身份或未展示的分页。 */
export function refreshPageReads(scope: number) {
  return queryClient.refetchQueries({
    type: 'active', queryKey: ['buyer', scope],
    predicate: ({ queryKey }) => PERIODIC_READS.has(String(queryKey[2])),
  }, { cancelRefetch: false });
}
