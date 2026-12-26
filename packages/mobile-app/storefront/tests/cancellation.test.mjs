/** 验证宿主无 AbortController 时切换身份能取消在途请求，且浏览器原生实现不会被覆盖。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryCancellation, supportedAbortController } from '../src/platform/cancellation.ts';

test('具备原生构造器时直接保留宿主实现', () => {
  assert.equal(supportedAbortController, globalThis.AbortController);
});

test('微信取消隔离操作、去重监听、忽略已移除或已结束的监听', () => {
  const first = new QueryCancellation();
  const second = new QueryCancellation();
  const called = [];
  // 监听器主动重复取消，验证信号已在首次通知前关闭且不会递归执行。
  const active = () => {
    assert.equal(first.signal.aborted, true);
    called.push('active');
    first.abort('重复触发');
  };
  // 已移除或错误事件名的监听不得被触发，保留这条记号用于最终断言。
  const removed = () => called.push('removed');
  first.signal.addEventListener('abort', active);
  first.signal.addEventListener('abort', active);
  first.signal.addEventListener('abort', removed);
  first.signal.removeEventListener('abort', removed);
  first.signal.addEventListener('other', removed);
  first.abort('已切店');
  first.signal.addEventListener('abort', removed);
  first.abort();
  assert.deepEqual(called, ['active']);
  assert.equal(first.signal.reason, '已切店');
  assert.equal(second.signal.aborted, false);
  second.abort();
  assert.equal(second.signal.reason.name, 'AbortError');
});
