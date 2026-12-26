/** 独立验证商品准入、结算费用、收货与订单限制。测试对象均为临时虚构数据。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { availableDepartments, currentSku, quantityLimit } from '../src/features/catalog/model.ts';
import { addressError, addressSummary, cleanAddress, fieldLimits } from '../src/features/address/model.ts';
import { addressWords } from '../src/words/address.ts';
import { isOtcEditBlocked, productLimitConflicts, summarizeCart } from '../src/features/cart/model.ts';
import { hasConsents, prepareOrder } from '../src/trade/checkout/model.ts';
import { hasHiddenGroup, permitsRefund, secondsLeft } from '../src/features/orders/model.ts';
import { formatPrice, localTime } from '../src/utils/display.ts';

const address = {
  name: '演示收件人', phone: '13800000000', province: '浙江省', city: '演示市', district: '演示区', detail: '虚构路 1 号',
};

test('店铺四种独立开关有效，药师离岗、缺货与下架不能通过手选规格绕过', () => {
  for (const [otcEnabled, privateEnabled, expected] of [
    [false, false, ['DAILY']], [false, true, ['DAILY', 'PRIVATE']],
    [true, false, ['DAILY', 'OTC']], [true, true, ['DAILY', 'PRIVATE', 'OTC']],
  ]) {
    assert.deepEqual(availableDepartments({ otcEnabled, privateEnabled }), expected);
  }
  const product = { department: 'OTC', maxPerOrder: 4, available: true };
  const sku = { availableStock: 5 };
  assert.equal(quantityLimit(product, sku, false), 0);
  assert.equal(quantityLimit(product, sku, true), 4);
  assert.equal(quantityLimit(product, { availableStock: 0 }, true), 0);
  assert.equal(quantityLimit({ ...product, available: false }, sku, true), 0);
  assert.equal(quantityLimit({ ...product, department: 'DAILY' }, { availableStock: 2 }, false), 2);
});

test('默认优先有货规格，登录复查保留原选择；库存变化后不能偷偷换成另一规格', () => {
  const empty = { id: 'first', availableStock: 0 };
  const stock = { id: 'next', availableStock: 2 };
  assert.equal(currentSku([empty, stock], ''), stock);
  assert.equal(currentSku([empty, stock], 'first'), empty);
  assert.equal(currentSku([empty, stock], 'next'), stock);
  assert.equal(currentSku([empty], ''), empty);
  assert.equal(currentSku([], ''), undefined);
});

test('只传本单允许的六项收货信息，逐字段校验并在摘要隐藏完整手机号', () => {
  assert.equal(addressError(address), '');
  assert.deepEqual(cleanAddress({ ...address, name: ' 演示收件人  ', id: 'address', isDefault: true }), address);
  for (const [key, value, hint] of [
    ['name', ' ', addressWords.invalidName], ['phone', '2'.repeat(11), addressWords.invalidPhone],
    ['phone', '1'.repeat(10), addressWords.invalidPhone], ['district', ' ', addressWords.invalidRegion],
    ['detail', '路', addressWords.invalidDetail], ['city', '省'.repeat(fieldLimits.city + 1), addressWords.invalidLength],
  ]) {
    assert.equal(addressError({ ...address, [key]: value }), hint);
  }
  const label = addressSummary(address);
  assert.equal(label.includes(address.phone), false);
  assert.ok(label.includes('138****0000'));
});

test('购物车不计入受阻或取消的行，数量和价签均以服务端整数分计算', () => {
  const items = [
    { skuId: 'first', priceCents: 1999, quantity: 3 },
    { skuId: 'second', priceCents: 1, quantity: 4 },
    { skuId: 'blocked', blockedReason: '停售', priceCents: 999, quantity: 1 },
  ];
  const selected = summarizeCart(items, ['second']);
  assert.deepEqual(selected, { items: [{ skuId: 'first', quantity: 3 }], cents: 5997, count: 3 });
  assert.equal(formatPrice(selected.cents), '¥59.97');
  assert.equal(formatPrice(summarizeCart(items, []).cents), '¥60.01');
  assert.equal(formatPrice(0), '¥0.00');
  for (const amount of [1.5, -1, NaN, Infinity]) assert.throws(() => formatPrice(amount), RangeError);
  assert.match(localTime('2026-05-01T00:00:00Z'), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});

test('混合履约必须按报价独立确认，提交清单不重定价或携带无关同意', () => {
  const quote = { requiresOtcConsent: true, requiresPrivateConsent: true, totalCents: 1580, quoteToken: 'quote' };
  const selection = { items: [{ skuId: '1', quantity: 2 }], fromCart: true };
  for (const otcConsent of [false, true]) {
    for (const privateConsent of [false, true]) {
      assert.equal(hasConsents(quote, { otcConsent, privateConsent }), otcConsent && privateConsent);
    }
  }
  const all = { privateConsent: true, otcConsent: true };
  const daily = { ...quote, requiresOtcConsent: false, requiresPrivateConsent: false };
  assert.equal(hasConsents(daily, { otcConsent: false, privateConsent: false }), true);
  assert.deepEqual(prepareOrder(selection, quote, address, all), {
    ...selection, address, ...all, quoteToken: 'quote', totalCents: 1580,
  });
  const next = prepareOrder({ ...selection, fromCart: false }, daily, address, all);
  assert.equal(next.fromCart, false);
  assert.equal(next.otcConsent || next.privateConsent, false);
});

test('单品限购合并已勾选的不同规格，超限可减量或取消勾选恢复，受限信息不得出现在提示中', () => {
  const first = { title: '演示商品', productId: 'a', skuId: 'small', quantity: 2, maxPerOrder: 2 };
  const next = { ...first, skuId: 'large' };
  // 同名但不同商品、未获授权、不可结算的行都不能计入第一件商品的限额。
  const others = [
    { ...first, productId: 'b', skuId: 'other' },
    { ...first, productId: '', title: '', skuId: 'hidden', maxPerOrder: 0 },
    { ...first, title: '受阻资料', skuId: 'blocked', quantity: 7, blockedReason: '暂停购买' },
  ];
  assert.deepEqual(productLimitConflicts([first, next, ...others], []), [
    { productId: 'a', title: '演示商品', count: 4, limit: 2 },
  ]);
  assert.deepEqual(productLimitConflicts([first, next, ...others], ['small']), []);
  assert.deepEqual(productLimitConflicts([{ ...first, quantity: 1 }, { ...next, quantity: 1 }], []), []);
  assert.deepEqual(productLimitConflicts([{ ...first, maxPerOrder: 5 }, next], [])[0].limit, 2);
});

test('药师离岗时只锁定药品改量，普通护理与私密商品可继续调整', () => {
  assert.equal(isOtcEditBlocked({ department: 'OTC' }, false), true);
  assert.equal(isOtcEditBlocked({ department: 'OTC' }, true), false);
  assert.equal(isOtcEditBlocked({ department: 'DAILY' }, false), false);
  assert.equal(isOtcEditBlocked({ department: 'PRIVATE' }, false), false);
});

test('隐藏分组、整单退款资格、过期时间均以原单为准，超时只收起支付动作', () => {
  const groups = [{ items: [{ quantity: 2 }, { quantity: 1 }] }];
  assert.equal(hasHiddenGroup({ groups, itemCount: 3 }), false);
  assert.equal(hasHiddenGroup({ groups, itemCount: 4 }), true);
  const order = { status: 'PAID', paymentStatus: 'SUCCESS', canRequestService: true, tickets: [] };
  assert.ok(permitsRefund(order));
  for (const changed of [
    { status: 'SHIPPED' }, { paymentStatus: 'REFUNDING' }, { canRequestService: false },
    { tickets: [{ kind: 'REFUND', status: 'OPEN' }] },
  ]) {
    assert.equal(permitsRefund({ ...order, ...changed }), false);
  }
  const expiresAt = '2026-01-01T12:00:00+08:00';
  const end = Date.parse(expiresAt);
  assert.equal(secondsLeft({ expiresAt }, end - 1), 1);
  assert.equal(secondsLeft({ expiresAt }, end), 0);
  assert.equal(secondsLeft({ expiresAt: 'invalid' }, end), 0);
});
