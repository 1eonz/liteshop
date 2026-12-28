/** 在独立 Node 测试进程注入与构建器相同的公开店号，验证 Zustand 状态和 Query 清理次序。 */
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import test, { beforeEach } from 'node:test';
import { queryClient } from '../src/api/query.ts';

globalThis.__SHOP_CODE__ = 'qihe';
globalThis.__APPROVED_SHOPS__ = [{ code: 'qihe' }, { code: 'songyu' }];
const { useBuyer, changePass, signIn, signOut, expireCredentials, syncStoreAccess, endVisit } =
  await import('../src/store/session.ts');
const pass = { expiresAt: '2030-01-01T00:00:00Z' };
const session = { expiresAt: '2030-01-02T00:00:00Z' };
const selection = { items: [{ skuId: 'item', quantity: 1 }], fromCart: true };
// 公开能力由服务端裁剪。核准资料到期时，设置版本和会话本身可以保持不变。
const shop = { code: 'qihe', revision: 1, privateEnabled: true, otcEnabled: true, pharmacistOnDuty: true };

// 每个用例独占一组缓存，检查受限选择和授权不依赖其余用例的执行顺序。
beforeEach(() => {
  queryClient.clear();
  signOut('qihe');
  useBuyer.setState({ access: undefined });
});

test('仅更新首页发布版本不会重置经营权限、买家身份或原单选择', () => {
  syncStoreAccess(shop);
  signIn(session);
  changePass(pass);
  useBuyer.setState({ selection });
  const before = useBuyer.getState();
  // 发布和撤回都只影响页面渲染。若误用装修版本做经营版本，已有买家会丢失选择。
  syncStoreAccess({ ...shop, home: { revision: 4, pageId: 2 } });
  syncStoreAccess({ ...shop, home: null });
  assert.equal(useBuyer.getState(), before);
});

test('开启专区、首次登录保留本页筛选和规格，主动退出清空受限缓存、查询和选择', () => {
  useBuyer.setState({ department: 'PRIVATE' });
  const wipe = useBuyer.getState().wipe;
  changePass(pass);
  assert.equal(useBuyer.getState().department, 'PRIVATE');
  signIn(session);
  const current = useBuyer.getState();
  assert.equal(current.pass, pass);
  assert.equal(current.department, 'PRIVATE');
  assert.equal(current.wipe, wipe);
  const key = ['buyer', current.scope, 'product'];
  queryClient.setQueryData(key, { title: '演示资料' });
  useBuyer.setState({ selection });
  changePass();
  assert.equal(queryClient.getQueryData(key), undefined);
  const next = useBuyer.getState();
  assert.equal(next.selection, undefined);
  assert.equal(next.department, undefined);
  assert.equal(next.session, session);
  assert.equal(next.wipe, wipe + 1);
});

test('同店版本变化重置授权，旧店迟到响应无效，切换后不沿用个人资料', () => {
  syncStoreAccess(shop);
  signIn(session);
  changePass(pass);
  useBuyer.setState({ selection });
  syncStoreAccess({ ...shop, code: 'other', revision: 3 });
  syncStoreAccess(shop);
  assert.equal(useBuyer.getState().selection, selection);
  syncStoreAccess({ ...shop, revision: 2 });
  assert.equal(useBuyer.getState().pass, undefined);
  assert.equal(useBuyer.getState().selection, undefined);
  assert.equal(useBuyer.getState().session, session);
  queryClient.setQueryData(['shop', 'qihe'], { code: 'qihe' });
  signOut('songyu');
  assert.equal(queryClient.getQueryData(['shop', 'qihe']), undefined);
  assert.equal(useBuyer.getState().shop, 'songyu');
  assert.equal(useBuyer.getState().access, undefined);
  assert.equal(useBuyer.getState().session, undefined);
});

test('同一版本下的许可或药师状态变化逐项撤回旧声明、受限检索、选择和报价，保留原买家', () => {
  for (const field of ['privateEnabled', 'otcEnabled', 'pharmacistOnDuty']) {
    syncStoreAccess(shop);
    signIn(session);
    changePass(pass);
    useBuyer.setState({ department: 'PRIVATE', selection });
    const before = useBuyer.getState();
    const keys = ['products', 'product', 'cart', 'order'].map((name) => ['buyer', before.scope, name]);
    for (const key of keys) queryClient.setQueryData(key, { title: '受限示例' });
    // 公开资料文字变化不能重置选中项、抽屉、确认页或输入中的表单。
    syncStoreAccess({ ...shop, name: '公示示例' });
    assert.equal(useBuyer.getState(), before);
    syncStoreAccess({ ...shop, [field]: false });
    const current = useBuyer.getState();
    assert.equal(current.scope, before.scope + 1);
    assert.equal(current.wipe, before.wipe + 1);
    assert.equal(current.department, undefined);
    assert.equal(current.selection, undefined);
    assert.equal(current.pass, undefined);
    assert.equal(current.session, session);
    for (const key of keys) assert.equal(queryClient.getQueryData(key), undefined);
  }
});

test('同店重新登录沿用经营基准，停业后重申只能保留原单访问，不能复原销售范围', () => {
  syncStoreAccess(shop);
  signOut();
  signIn(session);
  changePass(pass);
  const closed = { ...shop, privateEnabled: false, otcEnabled: false, pharmacistOnDuty: false };
  syncStoreAccess(closed);
  assert.equal(useBuyer.getState().pass, undefined);
  changePass(pass);
  syncStoreAccess(closed);
  const current = useBuyer.getState();
  assert.equal(current.pass, pass);
  assert.equal(current.access.privateEnabled, false);
  assert.equal(current.access.otcEnabled, false);
  assert.equal(current.session, session);
});

test('按服务端绝对到期时间撤销声明与登录，格式不可读时也禁止继续使用', () => {
  signIn(session);
  changePass(pass);
  expireCredentials(Date.parse(pass.expiresAt) - 1);
  assert.equal(useBuyer.getState().pass, pass);
  expireCredentials(Date.parse(pass.expiresAt));
  assert.equal(useBuyer.getState().pass, undefined);
  assert.equal(useBuyer.getState().session, session);
  expireCredentials(Date.parse(session.expiresAt));
  assert.equal(useBuyer.getState().session, undefined);
  changePass({ expiresAt: '' });
  expireCredentials();
  assert.equal(useBuyer.getState().pass, undefined);
});

test('未列入清单的店号不能替换当前店或清理当前操作', () => {
  signIn(session);
  useBuyer.setState({ selection });
  const before = useBuyer.getState();
  signOut('other');
  assert.equal(useBuyer.getState(), before);
});

test('按门店分项有效期撤回过期入口，清除购买意图，保留查原单权限', () => {
  const privateUntil = '2099-08-10T00:00:00+08:00';
  const otcUntil = '2099-08-11T00:00:00+08:00';
  const buyer = { expiresAt: '2099-08-12T00:00:00+08:00' };
  syncStoreAccess({ ...shop, privateUntil, otcUntil });
  signIn(buyer);
  changePass(buyer);
  useBuyer.setState({ department: 'PRIVATE', selection });
  const initial = useBuyer.getState();
  expireCredentials(Date.parse(privateUntil) - 1);
  assert.equal(useBuyer.getState(), initial);
  expireCredentials(Date.parse(privateUntil));
  const next = useBuyer.getState();
  assert.equal(next.access.privateEnabled, false);
  assert.equal(next.access.otcEnabled, true);
  assert.equal(next.access.pharmacistOnDuty, true);
  assert.equal(next.session, buyer);
  assert.equal(next.pass, undefined);
  assert.equal(next.selection, undefined);
  assert.equal(next.department, undefined);
  expireCredentials(Date.parse(otcUntil));
  assert.equal(useBuyer.getState().access.otcEnabled, false);
  assert.equal(useBuyer.getState().access.pharmacistOnDuty, false);
  syncStoreAccess({ ...shop, privateUntil: '', otcUntil: null });
  assert.equal(useBuyer.getState().access.privateEnabled, false);
  assert.equal(useBuyer.getState().access.otcEnabled, false);
});

test('远端注销失败依然立即清理本机，只有当前代次收到未确认提示', async () => {
  signIn(session);
  changePass(pass);
  useBuyer.setState({ selection });
  endVisit('songyu', Promise.reject(new Error('断网')));
  assert.equal(useBuyer.getState().session, undefined);
  assert.equal(useBuyer.getState().pass, undefined);
  assert.equal(useBuyer.getState().selection, undefined);
  await setImmediate();
  assert.equal(useBuyer.getState().logoutUnconfirmed, true);
  signIn(session);
  endVisit('songyu', Promise.resolve({ ok: false }));
  signIn(session);
  await setImmediate();
  assert.equal(useBuyer.getState().session, session);
  assert.equal(useBuyer.getState().logoutUnconfirmed, false);
  endVisit('songyu', Promise.resolve({ ok: true }));
  await setImmediate();
  assert.equal(useBuyer.getState().logoutUnconfirmed, false);
  endVisit('qihe');
  assert.equal(useBuyer.getState().shop, 'qihe');
});
