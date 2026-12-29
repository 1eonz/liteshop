/** 核对履约节点与服务端订单状态的映射，不能用退款状态推断签收或取消。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fulfillmentStep, orderListRecovery } from '../src/features/orders/model.ts';
import { orderWords } from '../src/words/orders.ts';

test('履约阶段从下单开始，到平台确认收货结束，取消单不显示后续节点', () => {
  const states = ['PENDING_PAYMENT', 'PAID', 'SHIPPED', 'COMPLETED'];
  assert.equal(states.length, orderWords.steps.length);
  assert.deepEqual(states.map(fulfillmentStep), [0, 1, 2, 3]);
  assert.equal(fulfillmentStep('CANCELLED'), null);
});

// 筛选中的订单流转后末页可能变空。保留筛选回到第一页，不把末页空误判成没有历史订单。
test('末页失效优先回到第一页，首屏无匹配才给出查看全部或选购入口', () => {
  assert.equal(orderListRecovery(3).action, 'first');
  for (const status of Object.keys(orderWords.statuses)) {
    assert.equal(orderListRecovery(2, status).action, 'first');
    assert.equal(orderListRecovery(1, status).action, 'all');
  }
  assert.equal(orderListRecovery(1).action, 'home');
});
