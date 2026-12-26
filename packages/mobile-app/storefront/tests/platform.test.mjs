/** 微信早期基础库只触发回调，H5 的 Taro 封装可能同时触发回调和 Promise，不能产生第二次业务响应。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { platformResult } from '../src/platform/bridge.ts';

test('一次性能力兼容回调、Promise、同步异常及重复结束', async () => {
  assert.equal(await platformResult(({ success }) => success('原生回调')), '原生回调');
  assert.equal(await platformResult(() => Promise.resolve('异步')), '异步');
  await assert.rejects(platformResult(({ fail }) => fail(new Error('取消'))), /取消/);
  await assert.rejects(platformResult(() => { throw new Error('缺少能力'); }), /缺少能力/);
  const value = await platformResult(({ success }) => {
    success('第一次');
    return Promise.reject(new Error('迟到的拒绝'));
  });
  assert.equal(value, '第一次');
});
