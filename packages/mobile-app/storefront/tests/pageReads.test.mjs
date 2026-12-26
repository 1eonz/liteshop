/** 使用真实 QueryObserver 模拟 Taro 页面保留在栈中。只使用本地 Promise，不启动浏览器或业务服务。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryObserver } from '@tanstack/react-query';
import { queryClient, refreshPageReads, waitForPageReads } from '../src/api/query.ts';

/** 预置上一次读数以单独观察复核行为。关闭页面仅禁用该页观察者，复现 tab 保留状态。 */
function observe(context, key, queryFn, enabled = true) {
  queryClient.setQueryData(key, '旧内容');
  const page = new QueryObserver(queryClient, { queryKey: key, queryFn, enabled, refetchOnMount: false });
  const unsubscribe = page.subscribe(() => undefined);
  context.after(() => {
    unsubscribe();
    queryClient.removeQueries({ queryKey: key, exact: true });
  });
  return page;
}

test('定时检查只复核当前代次可见列表、详情、购物车和原单，不唤醒隐藏页或重取地址与报价', async (context) => {
  const reads = [];
  const active = [
    ['products', 'home'], ['product', 'item'], ['cart'], ['orders', 'PAID', 1],
    ['order', 'original'], ['quote-items', [{ skuId: 'selected', quantity: 1 }]],
  ];
  for (const key of active) {
    observe(context, ['buyer', 2, ...key], async () => {
      reads.push(key);
      return '本次内容';
    });
  }
  // 另一代次或关闭的分页即使仍持有旧值，也只能由其后续真实访问触发。
  const unexpected = async () => { reads.push(['unexpected']); return ''; };
  observe(context, ['buyer', 1, 'order', 'previous'], unexpected);
  observe(context, ['buyer', 2, 'products', 'catalog'], unexpected, false);
  observe(context, ['buyer', 2, 'addresses'], unexpected);
  observe(context, ['buyer', 2, 'quote'], unexpected);
  observe(context, ['shop', 'test'], unexpected);
  await refreshPageReads(2);
  assert.deepEqual(reads, active);
});

test('断网恢复只等当前可见查询，延迟请求成功或明细撤回前均不允许放行，重叠复核不重发', async (context) => {
  const detail = Promise.withResolvers();
  let count = 0;
  let ready = false;
  const page = observe(context, ['buyer', 3, 'product', 'one'], () => {
    count += 1;
    return detail.promise;
  });
  const first = page.refetch();
  const recovery = waitForPageReads(3).then(() => { ready = true; });
  const overlap = refreshPageReads(3);
  await Promise.resolve();
  assert.equal(count, 1);
  assert.equal(ready, false);
  assert.equal(page.getCurrentResult().isFetching, true);
  detail.reject(new Error('本次无权读取'));
  await Promise.all([first, recovery, overlap]);
  assert.equal(count, 1);
  assert.equal(ready, true);
  assert.equal(page.getCurrentResult().isError, true);
  // 复核失败由本页错误状态处理，门店恢复逻辑禁止自行再次查询。
  await waitForPageReads(3);
  assert.equal(count, 1);
});
