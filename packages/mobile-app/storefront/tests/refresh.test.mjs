/** 用可控 Promise 验证原生刷新结束的时序，避免隐藏页误刷新和旧请求关闭新指示器。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRefreshCycle } from '../src/platform/refreshCycle.ts';

test('先核对门店，再读可见页面；失败、资格变化和正常结束均收起原生刷新', async () => {
  const events = [];
  const cycle = createRefreshCycle(() => events.push('stop'));
  // 只有当核对成功时才能看到这次读取，故意让它可能失败，检查 finally 是否可靠。
  const readPage = async () => { events.push('page'); };
  await cycle.run(async () => { events.push('shop'); return true; }, readPage);
  await cycle.run(async () => false, readPage);
  await assert.rejects(cycle.run(async () => { throw new Error('公示失败'); }, readPage), /公示失败/);
  await assert.rejects(cycle.run(async () => true, async () => { throw new Error('内容失败'); }), /内容失败/);
  assert.deepEqual(events, ['shop', 'page', 'stop', 'stop', 'stop', 'stop']);
});

test('连续下拉只执行一次，隐藏后立即结束，迟到响应不读取旧页或误停新一轮', async () => {
  const events = [];
  const cycle = createRefreshCycle(() => events.push('stop'));
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  // 两次手势之间模拟隐藏和重新进入，让旧请求在第二轮开始后才完成。
  const readPage = async () => { events.push('page'); };
  const earlier = cycle.run(() => first.promise, readPage);
  await cycle.run(async () => true, readPage);
  cycle.stop();
  cycle.stop();
  const later = cycle.run(() => second.promise, readPage);
  first.resolve(true);
  await earlier;
  assert.deepEqual(events, ['stop']);
  second.resolve(true);
  await later;
  assert.deepEqual(events, ['stop', 'page', 'stop']);
});
