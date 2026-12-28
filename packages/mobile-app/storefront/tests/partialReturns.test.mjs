/** 仅核验原单可见行、退回意图和逐笔资金状态。金额与运费是否退清始终由服务端核算。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { supportChoices, supportRequest, ticketFunds, unitsRemaining } from '../src/features/orders/model.ts';

const order = {
  status: 'SHIPPED', paymentStatus: 'SUCCESS', canRequestService: true, refundedCents: 0, tickets: [],
  groups: [{ items: [{ skuId: 'a', quantity: 4 }, { skuId: 'b', quantity: 1 }] }],
};
const partial = {
  ...order, refundedCents: 1099,
  groups: [{ items: [{ skuId: 'a', quantity: 4, returnableQuantity: 3 }, { skuId: 'b', quantity: 1 }] }],
  tickets: [{
    kind: 'REFUND', status: 'RESOLVED', inspection: { received: 1 }, refundVerified: true,
    refundCents: 1099, returnQuantity: 1,
  }],
};

test('交运前只允许整单退款，交运后独立选择整退或按件，服务和质量反馈不提交退货字段', () => {
  const unshipped = { ...order, status: 'PAID' };
  const base = { kind: 'REFUND', skuId: 'a', description: '说明' };
  assert.deepEqual(supportChoices(unshipped), ['SERVICE', 'QUALITY', 'REFUND']);
  assert.deepEqual(supportRequest(unshipped, 'REFUND', 'a', '说明', false, 1), base);
  assert.equal(supportRequest(unshipped, 'RETURN_UNITS', 'a', '说明', true, 1), undefined);
  for (const status of ['SHIPPED', 'COMPLETED']) {
    const original = { ...order, status };
    assert.deepEqual(supportChoices(original), ['SERVICE', 'QUALITY', 'REFUND', 'RETURN_UNITS']);
    for (const kind of ['REFUND', 'RETURN_UNITS']) {
      assert.equal(supportRequest(original, kind, 'a', '说明', false, 1), undefined);
    }
    // 整退不传零件数，按件只传本次正整数和原规格，不自报金额。
    assert.deepEqual(supportRequest(original, 'REFUND', 'a', '说明', true, 1), { ...base, returnRequested: true });
    assert.deepEqual(supportRequest(original, 'RETURN_UNITS', 'a', ' 说明 ', true, 4),
      { ...base, returnRequested: true, returnQuantity: 4 });
    for (const kind of ['SERVICE', 'QUALITY']) {
      assert.deepEqual(supportRequest(original, kind, 'a', '说明', true, 4), { ...base, kind });
    }
  }
});

test('部分退回核实后仍为 SUCCESS，只允许剩余规格和件数，拒绝缺失行、旧整退和空留言', () => {
  assert.equal(unitsRemaining(order.groups[0].items[0]), 4);
  assert.deepEqual(supportChoices(partial), ['SERVICE', 'QUALITY', 'RETURN_UNITS']);
  assert.equal(supportRequest(partial, 'REFUND', 'a', '说明', true, 1), undefined);
  for (const value of [0, -1, 0.5, NaN, 4]) {
    assert.equal(supportRequest(partial, 'RETURN_UNITS', 'a', '说明', true, value), undefined);
  }
  for (const [sku, quantity, description] of [['b', 2, '说明'], ['hidden', 1, '说明'], ['a', 1, ' ']]) {
    assert.equal(supportRequest(partial, 'RETURN_UNITS', sku, description, true, quantity), undefined);
  }
  assert.equal(supportRequest(partial, 'RETURN_UNITS', 'a', '说明', true, 3).returnQuantity, 3);
  const cleared = { skuId: 'a', quantity: 4, returnableQuantity: 0 };
  assert.equal(unitsRemaining(cleared), 0);
  assert.deepEqual(supportChoices({ ...partial, groups: [{ items: [cleared] }] }), ['SERVICE', 'QUALITY']);
});

test('在途、已实收未核实和累计退清时不再申请，拒绝单与后续退款都不改变先前工单', () => {
  const current = { kind: 'REFUND', status: 'OPEN', refundVerified: false, refundCents: 2198 };
  const rejected = { ...current, status: 'REJECTED' };
  assert.ok(supportChoices({ ...partial, tickets: [...partial.tickets, rejected] }).includes('RETURN_UNITS'));
  for (const update of [
    { paymentStatus: 'REFUNDING' }, { paymentStatus: 'REFUNDED' }, { tickets: [current] },
    { tickets: [{ ...current, status: 'RESOLVED', inspection: { received: 2 } }] },
  ]) assert.deepEqual(supportChoices({ ...partial, ...update }), ['SERVICE', 'QUALITY']);
  assert.deepEqual(supportChoices({ ...partial, canRequestService: false }), []);
  assert.deepEqual(supportChoices({ ...partial, groups: [] }), []);
  assert.equal(ticketFunds(current), 'unverified');
  assert.equal(ticketFunds(rejected), 'rejected');
  assert.equal(ticketFunds({ kind: 'REFUND', status: 'RESOLVED' }), 'unverified');
  assert.equal(ticketFunds(partial.tickets[0]), 'verified');
});
