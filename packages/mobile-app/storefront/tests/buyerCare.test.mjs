/** 经营服务的访问边界。用本机假身份核对请求配置和 React Query 缓存，不访问真实渠道。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { requestConfig, StoreError } from '../src/api/protocol.ts';
import { queryClient } from '../src/api/query.ts';
import { resolveIntent } from '../src/api/intent.ts';
import { canReadVoucher } from '../src/features/orders/model.ts';

globalThis.__SHOP_CODE__ = 'qihe';
globalThis.__APPROVED_SHOPS__ = [{ code: 'qihe' }, { code: 'songyu' }];
const { signOut, signIn, changePass, expireCredentials, useBuyer } = await import('../src/store/session.ts');
const scope = { origin: 'http://127.0.0.1:8110', shop: 'qihe', token: 'test', agePass: 'age', local: true };
const path = { orderId: 'example' };

test('凭证需要当前买家和已确认的声明，通知不外传声明，两个入口都禁止匿名 H5', () => {
  const voucher = requestConfig('getVoucher', { path }, scope);
  assert.equal(voucher.header.Authorization, 'Bearer test');
  assert.equal(voucher.header['X-Age-Pass'], 'age');
  assert.equal(requestConfig('getVoucher', { path }, { ...scope, agePass: undefined }).header['X-Age-Pass'], undefined);
  for (const operation of ['getNotifications', 'updateNotifications', 'getVoucher']) {
    assert.throws(() => requestConfig(operation, { path }, { ...scope, token: undefined }), { status: 401 });
    assert.throws(() => requestConfig(operation, { path }, { ...scope, publicOnly: true }), StoreError);
    if (operation === 'getVoucher') continue;
    const { header } = requestConfig(operation, {}, scope);
    assert.equal(header.Authorization, 'Bearer test');
    assert.equal(header['X-Age-Pass'], undefined);
  }
});

test('单渠道重试沿用请求号，变更渠道、撤销和更新修订号分别是新意图', async () => {
  let counter = 0;
  const issue = async () => String(++counter);
  const body = { subscribe: true, sms: false, revision: 1 };
  const first = await resolveIntent(undefined, 1, body, issue);
  assert.equal(await resolveIntent(first, 1, { ...body }, issue), first);
  for (const update of [{ sms: true }, { subscribe: false }, { revision: 2 }]) {
    assert.notEqual((await resolveIntent(first, 1, { ...body, ...update }, issue)).id, first.id);
  }
  const request = requestConfig('updateNotifications', { header: { 'X-Request-Id': first.id }, body }, scope);
  assert.equal(request.header['X-Request-Id'], first.id);
  assert.deepEqual(request.data, body);
});

test('实付单和已退款单可查原凭证，未支付、取消后迟到款和不完整的明细不展开凭证', () => {
  const order = { status: 'SHIPPED', paymentStatus: 'SUCCESS', itemCount: 2, groups: [{ items: [{ quantity: 2 }] }] };
  for (const paymentStatus of ['SUCCESS', 'REFUNDING', 'REFUNDED']) {
    assert.equal(canReadVoucher({ ...order, paymentStatus }), true);
  }
  for (const update of [
    { status: 'CANCELLED', paymentStatus: 'REFUNDED' }, { paymentStatus: 'UNPAID' }, { paymentStatus: 'PENDING' },
    { itemCount: 3 }, { groups: [] },
  ]) assert.equal(canReadVoucher({ ...order, ...update }), false);
});

test('声明过期、退登和切店会同步移除上一代次的凭证和站内记录', () => {
  for (const leave of [() => expireCredentials(Date.parse('2090-01-02')), () => signOut(), () => signOut('songyu')]) {
    signIn({ expiresAt: '2099-01-01T00:00:00Z' });
    changePass({ expiresAt: '2090-01-01T00:00:00Z' });
    const scope = useBuyer.getState().scope;
    const keys = [['buyer', scope, 'voucher', 'example', 'SHIPPED', 0], ['buyer', scope, 'notifications']];
    for (const key of keys) queryClient.setQueryData(key, '临时资料');
    leave();
    for (const key of keys) assert.equal(queryClient.getQueryData(key), undefined);
  }
});
