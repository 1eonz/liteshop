/** 支付与微信确认收货的离线时序验证。用可观察的能力替身检查调用顺序，不包含真实商户或凭据。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { StoreError } from '../src/api/protocol.ts';
import { runPayment, supportsPayment } from '../src/orders/detail/paymentFlow.ts';
import { isConfirmedReturn } from '../src/platform/receipt.ts';

const wechat = { orderId: 'order', mode: 'WECHAT', totalCents: 4980 };
const local = { orderId: 'order', mode: 'LOCAL', outcome: 'SUCCESS', totalCents: 4980 };
const request = 'intent';

/** 每次测试独占一次尝试，记录服务动作、原单和幂等域，替身不替用户决定最终付款状态。 */
function paymentFixture(isLocal = false) {
  const events = [];
  const finalOrder = { paymentStatus: 'SUCCESS' };
  const attempt = {
    mode: isLocal ? 'LOCAL' : 'WECHAT', paymentId: 'payment', orderId: 'order', status: 'PENDING', wechat: {},
  };
  const ports = {
    local: isLocal, weapp: true, active: () => true, canLaunch: () => true,
    // 只读查询独立于交易事件，既有断言仍逐个校验真正支付、模拟和渠道查证的次序。
    detail: async (id) => ({
      id, status: 'PENDING_PAYMENT', paymentStatus: events.length ? 'PENDING' : 'UNPAID',
      canPay: !events.length, totalCents: 4980,
    }),
    // 确认订单引用和请求号均来自最初的主动点击。
    start: async (orderId, id) => {
      events.push(['start', orderId, id]);
      return attempt;
    },
    // 原生能力只上报返回，不提供可直接记账的订单结果。
    native: async (args) => {
      events.push(['native', args]);
    },
    // 服务端查证唯一决定本次原生渠道的买家可见结果。
    check: async (orderId, id) => {
      events.push(['check', orderId, id]);
      return finalOrder;
    },
    // 演示返回未决或已付，取消路径仍须额外查询原单。
    simulate: async (paymentId, { outcome }, id) => {
      events.push(['simulate', paymentId, outcome, id]);
      return { paymentStatus: outcome };
    },
  };
  return { ports, events, attempt, finalOrder };
}

test('平台、构建和渠道必须匹配，发布浏览器和不一致的结果不得创建支付', async () => {
  assert.equal(supportsPayment('WECHAT', false, false), false);
  assert.equal(supportsPayment('LOCAL', false, true), false);
  assert.equal(supportsPayment('WECHAT', true, true), false);
  const { ports, events } = paymentFixture();
  for (const choice of [local, { ...wechat, outcome: 'SUCCESS' }]) {
    await assert.rejects(runPayment(choice, request, ports), StoreError);
  }
  await assert.rejects(runPayment(wechat, request, { ...ports, active: () => false }), StoreError);
  assert.deepEqual(events, []);
});

test('原生成功、取消、平台断线都只查询本单一次，不把客户端返回当成已支付', async () => {
  for (const error of [false, true]) {
    const { ports, events, finalOrder, attempt } = paymentFixture();
    finalOrder.paymentStatus = 'UNPAID';
    if (error) {
      // 当用户取消或平台无法返回结果，仍须查询原单才能恢复付款入口。
      ports.native = async (args) => {
        events.push(['native', args]);
        throw new Error('用户取消');
      };
    }
    assert.equal(await runPayment(wechat, request, ports), finalOrder);
    assert.deepEqual(events, [['start', 'order', request], ['native', attempt.wechat], ['check', 'order', request]]);
  }
});

test('创建支付失败按明确拒绝、网络故障和冲突区别恢复；身份变更不能继续查单', async () => {
  for (const status of [400, 403, 409, 500, 0]) {
    const { ports, events, finalOrder } = paymentFixture();
    // 模拟支付下单服务明确拒绝或断网。
    ports.start = async () => { throw new StoreError('演示失败', status); };
    if (status === 400 || status === 403) {
      await assert.rejects(runPayment(wechat, request, ports), { status });
      assert.deepEqual(events, []);
    } else {
      assert.equal(await runPayment(wechat, request, ports), finalOrder);
      assert.deepEqual(events, [['check', 'order', request]]);
    }
  }
  const { ports, events } = paymentFixture();
  let active = true;
  ports.active = () => active;
  // 用户在收银台期间退出登录，不以新会话查旧单。
  ports.native = async () => { active = false; };
  await assert.rejects(runPayment(wechat, request, ports), StoreError);
  assert.deepEqual(events, [['start', 'order', request]]);
});

test('错单、错误渠道直接拒绝；已有结果或缺少微信参数时不再唤起收银台', async () => {
  for (const change of [{ orderId: 'other' }, { mode: 'LOCAL' }, { status: 'SUCCESS' }, { wechat: undefined }]) {
    const { ports, attempt, events, finalOrder } = paymentFixture();
    Object.assign(attempt, change);
    if (change.orderId || change.mode) await assert.rejects(runPayment(wechat, request, ports), StoreError);
    else assert.equal(await runPayment(wechat, request, ports), finalOrder);
    assert.equal(events.some(([name]) => name === 'native'), false);
  }
});

test('本机三种结果仅由演示接口决定，取消和模拟断线回查原订单', async () => {
  for (const outcome of ['SUCCESS', 'PENDING', 'CANCEL']) {
    const { ports, events, finalOrder } = paymentFixture(true);
    const order = await runPayment({ ...local, outcome }, request, ports);
    assert.deepEqual(events[1], ['simulate', 'payment', outcome, request]);
    if (outcome === 'CANCEL') {
      assert.equal(order, finalOrder);
      assert.deepEqual(events[2], ['check', 'order', request]);
    } else {
      assert.equal(order.paymentStatus, outcome);
      assert.equal(events.length, 2);
    }
  }
  const { ports, finalOrder } = paymentFixture(true);
  ports.simulate = async () => { throw new Error('模拟断线'); };
  assert.equal(await runPayment(local, request, ports), finalOrder);
});

test('买家点击前已改价或订单不再可付时只刷新原单，不发起支付', async () => {
  for (const change of [{ totalCents: 4680 }, { canPay: false }, { paymentStatus: 'PENDING' }]) {
    const { ports, events } = paymentFixture();
    const changed = { ...await ports.detail('order'), ...change };
    ports.detail = async () => changed;
    assert.equal(await runPayment(wechat, request, ports), changed);
    assert.deepEqual(events, []);
  }
});

test('预支付创建期间发生改价时核实原尝试，不调原生收银台也不提交模拟付款', async () => {
  for (const choice of [wechat, local]) {
    const { ports, events } = paymentFixture(choice === local);
    const read = ports.detail;
    const reads = [];
    ports.detail = async (id) => {
      reads.push(id);
      return { ...await read(id), totalCents: reads.length === 1 ? 4980 : 4680 };
    };
    await runPayment(choice, request, ports);
    assert.deepEqual(reads, ['order', 'order']);
    assert.deepEqual(events, [['start', 'order', request], ['check', 'order', request]]);
  }
});

test('支付核对期间离开页面，未创建时中止，已创建时仅查证原尝试', async () => {
  const { ports, events } = paymentFixture();
  ports.canLaunch = () => false;
  await assert.rejects(runPayment(wechat, request, ports), StoreError);
  assert.deepEqual(events, []);
  ports.canLaunch = () => !events.length;
  await runPayment(wechat, request, ports);
  assert.deepEqual(events, [['start', 'order', request], ['check', 'order', request]]);
});

test('微信收货必须同时匹配组件来源、操作状态、公开商户号和原支付单', () => {
  const appId = 'wx1183b055aeec94d1';
  const message = { status: 'success', req_extradata: { merchant_id: 'demo', merchant_trade_no: 'trade' } };
  const referrer = { appId, extraData: message };
  assert.equal(isConfirmedReturn(referrer, 'demo', 'trade'), true);
  for (const invalid of [
    undefined, {}, { appId }, { ...referrer, appId: 'unknown' }, { appId, extraData: null },
    { appId, extraData: { ...message, status: 'cancel' } }, { appId, extraData: { status: 'success' } },
    { appId, extraData: { status: 'success', req_extradata: {} } },
  ]) {
    assert.equal(isConfirmedReturn(invalid, 'demo', 'trade'), false);
  }
  assert.equal(isConfirmedReturn(referrer, 'other', 'trade'), false);
  assert.equal(isConfirmedReturn(referrer, 'demo', 'other'), false);
  assert.equal(isConfirmedReturn(referrer, '', 'trade'), false);
});
