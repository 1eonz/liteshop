/** 移动端的唯一请求缓存。页面隐藏或授权变化会集中过期，禁止持久化、自动重放和跨账号共享。 */
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    // 不让浏览器把写入排队到重新联网后再执行。网络不可用时直接展示失败，退出仍会清理本地。
    queries: { staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: false, networkMode: 'always' },
    mutations: { retry: 0, gcTime: 0, networkMode: 'always' },
  },
});
