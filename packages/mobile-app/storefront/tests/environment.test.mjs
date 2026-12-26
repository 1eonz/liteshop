/** 使用 Node 自带测试工具检查编译入口，完全离线，不连接任何服务。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { API_BASE } from '@liteshop/shared-types';
import { resolveEnvironment } from '../config/environment.ts';

test('本机模拟配置固定使用独立 v2 端口，忽略发布地址', () => {
  const local = resolveEnvironment('weapp', 'local', 'https://ignored.example.org');
  assert.equal(local.origin + API_BASE, 'http://127.0.0.1:8110/api/v2');
  assert.equal(local.merchantId, '');
  assert.equal(local.appId, 'touristappid');
  assert.equal(local.local, true);
  assert.equal(local.shopCode, 'qihe');
});

test('公开店号遵守契约，普通构建默认栖和，本地构建不受发布参数影响', () => {
  const base = ['h5', 'release', 'https://shop.example.org', undefined, undefined];
  assert.equal(resolveEnvironment(...base).shopCode, 'qihe');
  for (const code of ['songyu', 'store-1', 'b'.repeat(40)]) {
    assert.equal(resolveEnvironment(...base, code).shopCode, code);
  }
  for (const code of ['', 'A', 'abc_def', 'a'.repeat(41), '店铺', 'other?hidden=1']) {
    assert.throws(() => resolveEnvironment(...base, code), /STOREFRONT_SHOP_CODE/);
  }
  assert.equal(resolveEnvironment('weapp', 'local', undefined, undefined, undefined, 'other').shopCode, 'qihe');
});

test('无效平台、缺失模式和不完整的发布参数均中止构建', () => {
  assert.throws(() => resolveEnvironment('other', 'local'));
  assert.throws(() => resolveEnvironment('weapp', undefined));
  assert.throws(() => resolveEnvironment('h5', 'release'));
  assert.throws(() => resolveEnvironment('weapp', 'release', 'https://shop.example.org'));
});

test('正式服务地址不接受本地、明文或含有其他信息的地址', () => {
  for (const url of [
    'http://shop.example.org', 'https://127.0.0.1', 'https://localhost',
    'https://api.localhost', 'https://dev.local', 'https://[::1]',
    'https://user@shop.example.org', 'https://shop.example.org/path', 'https://shop.example.org?query',
  ]) {
    assert.throws(() => resolveEnvironment('h5', 'release', url), url);
  }
});

test('发布配置不启用模拟能力，服务地址只追加一次 v2 路径', () => {
  const options = resolveEnvironment('weapp', 'release', 'https://shop.example.org/', 'wx0000000000000000');
  assert.equal(options.local, false);
  assert.equal(options.origin + API_BASE, 'https://shop.example.org/api/v2');
  assert.throws(() => resolveEnvironment('weapp', 'release', 'https://shop.example.org', 'wx0000000000000000', 'not-an-id'));
});
