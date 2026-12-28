/** 核对履约节点与服务端订单状态的映射，不能用退款状态推断签收或取消。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fulfillmentStep } from '../src/features/orders/model.ts';
import { orderWords } from '../src/words/orders.ts';

test('履约阶段从下单开始，到平台确认收货结束，取消单不显示后续节点', () => {
  const states = ['PENDING_PAYMENT', 'PAID', 'SHIPPED', 'COMPLETED'];
  assert.equal(states.length, orderWords.steps.length);
  assert.deepEqual(states.map(fulfillmentStep), [0, 1, 2, 3]);
  assert.equal(fulfillmentStep('CANCELLED'), null);
});
