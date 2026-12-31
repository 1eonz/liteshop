/** 独立验证商品准入、结算费用、收货与订单限制。测试对象均为临时虚构数据。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { availableDepartments, currentSku, quantityLimit } from '../src/features/catalog/model.ts';
import { addressError, addressSummary, cleanAddress, fieldLimits } from '../src/features/address/model.ts';
import { addressWords } from '../src/words/address.ts';
import { cartAvailability, cartCheckState, isOtcEditBlocked, productLimitConflicts, summarizeCart } from '../src/features/cart/model.ts';
import { hasConsents, prepareOrder } from '../src/trade/checkout/model.ts';
import { hasHiddenGroup, permitsRefund, permitsReturn, secondsLeft } from '../src/features/orders/model.ts';
import { formatPrice, localTime } from '../src/utils/display.ts';
import { checkQuoteItems } from '../src/services/checkout/checkQuoteItems.ts';
import { StoreError } from '../src/api/protocol.ts';
import { createCheckoutGate } from '../src/features/cart/checkoutGate.ts';

/** H5 导航先受理再隐藏，微信返回可能重复派发显示事件，两种顺序都不能提前释放当前锁。 */
test('结算只压栈一次，真实返回或明确失败后才允许再次购买', () => {
  const gate = createCheckoutGate();
  const first = gate.begin();
  assert.ok(first);
  assert.equal(gate.show(), false);
  assert.equal(gate.begin(), undefined);
  gate.hide();
  assert.equal(gate.begin(), undefined);
  assert.equal(gate.show(), true);
  const second = gate.begin();
  assert.ok(second);
  assert.equal(gate.fail(first), false);
  assert.equal(gate.blocked(), true);
  assert.equal(gate.fail(second), true);
  assert.ok(gate.begin());
});

/** 丢失改量回执后旧金额仍可见，此时只准重新查车，读取成功才重新开放操作。 */
test('购物车在写入、跳转和结果待核期间不得继续结算', () => {
  const idle = { active: true, reading: false, writing: false, navigating: false, confirmed: true };
  assert.deepEqual(cartAvailability(idle), { disabled: false, canReload: false });
  assert.deepEqual(cartAvailability({ ...idle, confirmed: false }), { disabled: true, canReload: true });
  // 连点提交、切到后台、主动重试和页面切换中的回调均不得再开启一次读取或写入。
  for (const pending of [{ reading: true }, { writing: true }, { navigating: true }, { active: false }]) {
    for (const confirmed of [true, false]) {
      assert.deepEqual(cartAvailability({ ...idle, ...pending, confirmed }), { disabled: true, canReload: false });
    }
  }
});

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
  // 默认规格初次展示后也需要固定。召回后仍显示原价签，规格被移除时不得自动切换到贵款。
  const cheap = { ...empty, availableStock: 1, priceCents: 200 };
  const dear = { ...stock, priceCents: 300 };
  const original = currentSku([cheap, dear], '').id;
  assert.equal(currentSku([dear, empty], original), empty);
  assert.equal(currentSku([dear], original), undefined);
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

test('购物车全选按可用规格判断，半选后取消全部与没有可选项都显示空圈', () => {
  // 第一种规格有两件，恰好等于可选规格数。只按件数判断会误报全选。
  const lines = [
    { skuId: 'first', priceCents: 1999, quantity: 2 },
    { skuId: 'second', priceCents: 100, quantity: 1 },
    { skuId: 'blocked', blockedReason: '停售', priceCents: 999, quantity: 1 },
  ];
  const partial = summarizeCart(lines, ['second']);
  assert.equal(cartCheckState(partial.items.length, 2), 'mixed');
  assert.equal(cartCheckState(summarizeCart(lines, []).items.length, 2), true);
  assert.equal(cartCheckState(summarizeCart(lines, ['first', 'second']).items.length, 2), false);
  assert.equal(cartCheckState(0, 0), false);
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

test('报价复核按原商品去重，任一规格撤回、改价、召回或商品合计超限时不得沿用旧报价', async () => {
  const shared = { department: 'DAILY', title: '测试商品', imageKey: 'demo' };
  const small = { id: 'small', label: '小', availableStock: 2, priceCents: 150 };
  const large = { id: 'large', label: '大', availableStock: 3, priceCents: 200 };
  const product = { ...shared, id: 'one', skus: [small, large], maxPerOrder: 4, available: true };
  const items = product.skus.map((sku) => ({
    ...shared, productId: product.id, skuId: sku.id, skuLabel: sku.label, quantity: 2, priceCents: sku.priceCents,
  }));
  const quote = { groups: [{ items }] };
  const reads = [];
  assert.equal(await checkQuoteItems(quote, async (id) => {
    reads.push(id);
    return product;
  }), true);
  assert.deepEqual(reads, ['one']);
  // 旧报价没有快照仍兼容，新报价的成交退回条款变化后必须重新核价。
  const reviewed = { groups: [{ items: items.map((line) => ({ ...line, returnPolicy: '原条款' })) }] };
  assert.equal(await checkQuoteItems(reviewed, async () => ({ ...product, returnPolicy: '原条款' })), true);
  assert.equal(await checkQuoteItems(reviewed, async () => ({ ...product, returnPolicy: '新条款' })), false);
  // 不重算总价。任何已展示行发生变化均须用户重新报价并确认。
  for (const change of [
    { available: false }, { maxPerOrder: 3 }, { title: '另一项' }, { department: 'PRIVATE' },
    { skus: [large] }, { skus: [{ ...small, priceCents: 200 }, large] },
    { skus: [small, { ...large, availableStock: 1 }] }, { skus: [{ ...small, label: '新款' }, large] },
  ]) {
    assert.equal(await checkQuoteItems(quote, async () => ({ ...product, ...change })), false);
  }
  assert.equal(await checkQuoteItems({ groups: [] }, async () => product), false);
  for (const status of [403, 404]) {
    assert.equal(await checkQuoteItems(quote, async () => { throw new StoreError('已撤回', status); }), false);
  }
  await assert.rejects(checkQuoteItems(quote, async () => { throw new StoreError('断网'); }), /断网/);
});

test('多商品报价分批复核，遇到已撤回商品后停止后续批次，不对每个规格重复读详情', async () => {
  const items = Array.from({ length: 9 }, (_, index) => ({ productId: String(index) }));
  const seen = [];
  const available = await checkQuoteItems({ groups: [{ items }] }, async (id) => {
    seen.push(id);
    return { available: false };
  });
  assert.equal(available, false);
  assert.deepEqual(seen, ['0', '1', '2', '3']);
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

test('交运和签收后仅允许整单退回，开放中或已实收的退回申请不能重复建立', () => {
  const order = { status: 'SHIPPED', paymentStatus: 'SUCCESS', canRequestService: true, tickets: [] };
  const pending = { kind: 'REFUND', status: 'OPEN', returnRequested: true };
  for (const status of ['SHIPPED', 'COMPLETED']) {
    const shipped = { ...order, status };
    assert.equal(permitsRefund(shipped), false);
    assert.equal(permitsReturn(shipped), true);
    assert.equal(permitsReturn({ ...shipped, tickets: [{ kind: 'QUALITY', status: 'OPEN' }] }), true);
    assert.equal(permitsReturn({ ...shipped, tickets: [{ ...pending, status: 'REJECTED' }] }), true);
    for (const change of [
      { paymentStatus: 'REFUNDING' }, { paymentStatus: 'REFUNDED' }, { canRequestService: false },
      { tickets: [pending] }, { tickets: [{ ...pending, status: 'RESOLVED', inspection: { received: 3 } }] },
    ]) assert.equal(permitsReturn({ ...shipped, ...change }), false);
  }
  assert.equal(permitsReturn({ ...order, status: 'PAID' }), false);
});
