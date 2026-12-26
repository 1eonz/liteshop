/** 传输层只拼接本机虚构请求，不访问任何网络。测试授权头的适用范围与响应校验。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { StoreError, requestConfig, errorText, unwrap } from '../src/api/protocol.ts';
import { uuidFromBytes, resolveIntent } from '../src/api/intent.ts';
import { feedback } from '../src/words/feedback.ts';
import { addressWords } from '../src/words/address.ts';

const scope = {
  origin: 'http://127.0.0.1:8110', shop: 'qihe', token: 'buyer', agePass: 'confirmation', local: true, publicOnly: false,
};

test('店铺、登录与取货资料不携带专区声明，授权后的目录同时携带会话与声明', () => {
  for (const operation of ['getShop', 'login']) {
    const { header } = requestConfig(operation, {}, scope);
    assert.equal(header.Authorization, undefined);
    assert.equal(header['X-Age-Pass'], undefined);
  }
  for (const operation of ['confirmAge', 'listAddresses', 'listOrders']) {
    const { header } = requestConfig(operation, {}, scope);
    assert.equal(header.Authorization, 'Bearer buyer');
    assert.equal(header['X-Age-Pass'], undefined);
  }
  const { url, header } = requestConfig('listProducts', {
    query: { q: '试用 & 1', page: 1, size: 4, department: undefined, empty: '' },
    header: { 'X-Shop-Code': 'another', Authorization: 'other' },
  }, scope);
  assert.equal(url, scope.origin + '/api/v2/products?q=' + encodeURIComponent('试用 & 1') + '&page=1&size=4');
  assert.equal(header.Authorization, 'Bearer buyer');
  assert.equal(header['X-Age-Pass'], 'confirmation');
  assert.equal(header['X-Shop-Code'], 'qihe');
});

test('路径单段编码、请求标识和类型一致，缺少授权或发布模拟入口都会拒绝请求', () => {
  const body = { mode: 'ADD', quantity: 1 };
  const header = { 'X-Request-Id': 'request-1' };
  const request = requestConfig('setCartItem', { body, header, path: { skuId: 'a/b' } }, scope);
  assert.equal(request.url, scope.origin + '/api/v2/cart/items/a%2Fb');
  assert.equal(request.method, 'PUT');
  assert.equal(request.header['Content-Type'], 'application/json');
  assert.equal(request.header['X-Request-Id'], header['X-Request-Id']);
  assert.equal(request.data, body);
  assert.throws(() => requestConfig('getProduct', { path: { productId: '..' } }, scope), StoreError);
  assert.throws(() => requestConfig('getProduct', {}, scope), StoreError);
  assert.throws(() => requestConfig('getCart', {}, { ...scope, token: undefined }), { status: 401 });
  assert.throws(() => requestConfig('simulatePayment', {}, { ...scope, local: false }), StoreError);
});

test('业务错误不能伪装成功，未知异常不回显原始内容，字段错误提供修正提示', () => {
  const body = { requestId: 'r', code: 0, data: { ok: true } };
  assert.equal(unwrap(200, body), body.data);
  for (const input of [null, 'html', {}, { ...body, code: 1 }, { ...body, data: null }]) {
    assert.throws(() => unwrap(200, input), StoreError);
  }
  assert.throws(() => unwrap(401, body), { message: feedback.loginAgain });
  assert.throws(() => unwrap(500, body), { status: 500 });
  assert.throws(() => unwrap(422, { requestId: 'r', code: 1, i18nKey: 'bad', message: '请检查', field: 'province' }),
    { status: 422, message: '请检查', field: 'province' });
  assert.equal(errorText(new StoreError('请检查', 422, 'province')), addressWords.invalidProvince);
  assert.equal(errorText(new StoreError('请检查')), '请检查');
  assert.equal(errorText(new Error('平台内部异常')), feedback.failed);
});

test('请求号严格使用 16 字节，保留原始随机数，同一意图重试沿用标识、其他参数或身份换新', async () => {
  const input = new Uint8Array(16).fill(255);
  assert.equal(uuidFromBytes(input), 'ffffffff-ffff-4fff-bfff-ffffffffffff');
  assert.ok(input.every((byte) => byte === 255));
  assert.throws(() => uuidFromBytes(input.slice(1)), RangeError);
  let count = 0;
  // 递增编号仅用于观察生成次数，正式业务不能使用此生成器。
  const create = async () => String(++count);
  const prior = await resolveIntent(undefined, 1, { quantity: 1 }, create);
  assert.equal(await resolveIntent(prior, 1, { quantity: 1 }, create), prior);
  assert.notEqual((await resolveIntent(prior, 1, { quantity: 2 }, create)).id, prior.id);
  assert.notEqual((await resolveIntent(prior, 2, { quantity: 1 }, create)).id, prior.id);
  assert.equal(count, 3);
});
