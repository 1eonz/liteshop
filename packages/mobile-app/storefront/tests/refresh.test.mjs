/** 用可控 Promise 验证原生刷新结束的时序，避免隐藏页误刷新和旧请求关闭新指示器。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRefreshCycle } from '../src/platform/refreshCycle.ts';

test('先核对门店，再读可见页面；失败、资格变化和正常结束均收起原生刷新', async () => {
  const events = [];
  const cycle = createRefreshCycle();
  // 微信手势提供收尾回调，普通定时复核不调用原生下拉接口。
  const finish = () => events.push('stop');
  // 只记录门店核对通过后的页面读取，后面的失败用例单独模拟异常。
  const readPage = async () => { events.push('page'); };
  await cycle.run(async () => { events.push('shop'); return true; }, readPage, finish);
  await cycle.run(async () => false, readPage, finish);
  await assert.rejects(cycle.run(async () => { throw new Error('公示失败'); }, readPage, finish), /公示失败/);
  await assert.rejects(cycle.run(async () => true, async () => { throw new Error('内容失败'); }, finish), /内容失败/);
  assert.deepEqual(events, ['shop', 'page', 'stop', 'stop', 'stop', 'stop']);
});

test('连续下拉只执行一次，隐藏后立即结束，迟到响应不读取旧页或误停新一轮', async () => {
  const events = [];
  const cycle = createRefreshCycle();
  // 记录每次收起下拉指示器的时机，检查隐藏与迟到响应不会重复收尾。
  const finish = () => events.push('stop');
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  // 两次手势之间模拟隐藏和重新进入，让旧请求在第二轮开始后才完成。
  const readPage = async () => { events.push('page'); };
  const earlier = cycle.run(() => first.promise, readPage, finish);
  await cycle.run(async () => true, readPage, finish);
  cycle.stop();
  cycle.stop();
  const later = cycle.run(() => second.promise, readPage, finish);
  first.resolve(true);
  await earlier;
  assert.deepEqual(events, ['stop']);
  second.resolve(true);
  await later;
  assert.deepEqual(events, ['stop', 'page', 'stop']);
});

test('下拉加入未结束的定时复核，等在途商品查询完成后只收起一次指示器', async () => {
  const events = [];
  const cycle = createRefreshCycle();
  const detail = Promise.withResolvers();
  // 模拟门店核对通过，用调用次数判断定时复核与手动下拉是否合并。
  const shop = async () => { events.push('shop'); return true; };
  // 暂停商品读取，允许下拉和下一次计时在同一轮请求完成前到达。
  const page = async () => { events.push('product'); await detail.promise; };
  // 标记原生指示器收起的时刻，确认它只在商品返回后触发一次。
  const finish = () => events.push('stop');
  // 复核先于下拉开始，期间再次计时也不能重复查门店、冲掉原生回调。
  const pending = cycle.run(shop, page);
  await cycle.run(shop, page, finish);
  await cycle.run(shop, page);
  assert.deepEqual(events, ['shop', 'product']);
  detail.resolve();
  await pending;
  await cycle.run(shop, page);
  assert.deepEqual(events, ['shop', 'product', 'stop', 'shop', 'product']);
});
