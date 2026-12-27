/** 离线校验正式 H5 的公开范围，使用构建配置与共享契约逐个核对，不发出网络请求。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { routes } from '@liteshop/shared-types';
import { resolveEnvironment } from '../config/environment.ts';
import { requestConfig, StoreError } from '../src/api/protocol.ts';
import { channelShop, publicDepartment, publicProducts } from '../src/platform/catalogAccess.ts';

// 用示例域名和虚构应用标识构造四类构建选项。测试不加载商户资料，也不接入平台。
const origin = 'https://shop.example.org';
const appId = 'wx0000000000000000';
const release = resolveEnvironment('h5', 'release', origin, undefined, undefined, 'qihe');
const shop = { code: 'qihe', revision: 1, privateEnabled: true, otcEnabled: true, pharmacistOnDuty: true };
// 即使调用方误传演示会话和声明，正式 H5 的请求层仍须完全去掉这些头。
const identity = { shop: shop.code, token: 'example', agePass: 'example' };

test('仅正式 H5 限定公开浏览，微信及两端本机包保留原声明与账号能力', () => {
  assert.equal(release.publicOnly, true);
  for (const config of [
    resolveEnvironment('weapp', 'release', origin, appId, undefined, 'qihe'),
    resolveEnvironment('h5', 'local'),
    resolveEnvironment('weapp', 'local'),
  ]) {
    assert.equal(config.publicOnly, false);
    assert.equal(channelShop(shop, config.publicOnly), shop);
    const scope = { ...config, ...identity };
    const declaration = requestConfig('confirmAge', { body: { confirmed: true } }, scope);
    assert.equal(declaration.method, 'POST');
    assert.equal(declaration.header.Authorization, 'Bearer example');
    const history = requestConfig('getOrder', { path: { orderId: 'original' } }, scope);
    assert.equal(history.header['X-Age-Pass'], 'example');
  }
});

test('正式 H5 只能匿名读取门店、列表和商品，拒绝非公开查询、声明、登录和所有写操作', () => {
  const scope = { ...release, ...identity };
  for (const operation of Object.keys(routes)) {
    // 将契约中的占位符补全，确保拒绝原因是渠道限制，而非恰好缺少路径参数。
    const path = Object.fromEntries(Array.from(routes[operation].path.matchAll(/\{(\w+)\}/g), ([, field]) => [field, 'item']));
    const input = { path, header: { 'X-Request-Id': 'example' } };
    if (!['getShop', 'listProducts', 'getProduct'].includes(operation)) {
      assert.throws(() => requestConfig(operation, input, scope), StoreError);
      continue;
    }
    const config = requestConfig(operation, input, scope);
    assert.equal(config.method, 'GET');
    assert.deepEqual(config.header, { 'X-Shop-Code': 'qihe', Accept: 'application/json' });
    assert.equal(config.data, undefined);
  }
  // 搜索允许未选类目及两种公开类目。非法筛选和随 GET 意外携带的写入正文都不能交给平台。
  for (const department of [undefined, 'DAILY', 'OTC']) {
    const result = requestConfig('listProducts', { query: { department, q: '示例' } }, scope);
    assert.ok(result.url.includes(encodeURIComponent('示例')));
  }
  for (const department of ['PRIVATE', 'unknown']) {
    assert.throws(() => requestConfig('listProducts', { query: { department } }, scope), StoreError);
  }
  assert.throws(() => requestConfig('getShop', { body: { confirmed: true } }, scope), StoreError);
});

test('同店范围按公开渠道比较，营业版本、OTC 开关与药师状态照常生效', () => {
  const current = channelShop(shop, release.publicOnly);
  assert.equal(current.privateEnabled, false);
  assert.equal(channelShop({ ...shop, privateUntil: '2030-01-01T00:00:00Z' }, true).privateUntil, null);
  assert.equal(shop.privateEnabled, true);
  assert.deepEqual(channelShop({ ...shop, privateEnabled: false }, true), current);
  for (const change of [{ revision: 2 }, { otcEnabled: false }, { pharmacistOnDuty: false }]) {
    assert.notDeepEqual(channelShop({ ...shop, ...change }, true), current);
  }
});

test('正式 H5 目录与直链只显示日用及已开放的药品，混入受限行时不带回原统计', () => {
  const daily = { department: 'DAILY' };
  const pharmacy = { department: 'OTC' };
  const products = { list: [daily, pharmacy], total: 40, page: 1, size: 2 };
  assert.equal(publicProducts(products, true), products);
  assert.equal(publicDepartment('PRIVATE', true), false);
  assert.equal(publicDepartment('OTC', false), false);
  assert.equal(publicDepartment('DAILY', false), true);
  const mixed = { ...products, list: [...products.list, { department: 'PRIVATE' }] };
  assert.deepEqual(publicProducts(mixed, true), { ...products, total: 2 });
  assert.deepEqual(publicProducts(mixed, false), { ...products, list: [daily], total: 1 });
  const categories = [daily, pharmacy, { department: 'PRIVATE' }];
  assert.deepEqual(publicProducts({ ...mixed, categories }, true).categories, [daily, pharmacy]);
  assert.deepEqual(publicProducts({ ...products, categories }, false).categories, [daily]);
});
