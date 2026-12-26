/** 在独立 Node 测试进程注入与构建器相同的公开店号，验证 Zustand 状态和 Query 清理次序。 */
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import test, { beforeEach } from 'node:test';
import { queryClient } from '../src/api/query.ts';

globalThis.__SHOP_CODE__ = 'qihe';
const { useBuyer, changePass, signIn, signOut, expireCredentials, syncRevision, endVisit } =
  await import('../src/store/session.ts');
const pass = { expiresAt: '2030-01-01T00:00:00Z' };
const session = { expiresAt: '2030-01-02T00:00:00Z' };
const selection = { items: [{ skuId: 'item', quantity: 1 }], fromCart: true };

// 每个用例独占一组缓存，检查受限选择和授权不依赖其余用例的执行顺序。
beforeEach(() => {
  queryClient.clear();
  signOut('qihe');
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
  syncRevision('qihe', 1);
  signIn(session);
  changePass(pass);
  useBuyer.setState({ selection });
  syncRevision('other', 3);
  syncRevision('qihe', 1);
  assert.equal(useBuyer.getState().selection, selection);
  syncRevision('qihe', 2);
  assert.equal(useBuyer.getState().pass, undefined);
  assert.equal(useBuyer.getState().selection, undefined);
  assert.equal(useBuyer.getState().session, session);
  queryClient.setQueryData(['shop', 'qihe'], { code: 'qihe' });
  signOut('songyu');
  assert.equal(queryClient.getQueryData(['shop', 'qihe']), undefined);
  assert.equal(useBuyer.getState().shop, 'songyu');
  assert.equal(useBuyer.getState().revision, undefined);
  assert.equal(useBuyer.getState().session, undefined);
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
