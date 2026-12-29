/** 纯日用品活动的展示与订单传参。金额、余量及核销最终由后端判定。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { dailyQuote, eligibleOffer, offerText } from '../src/features/membership/model.ts';
import { prepareOrder } from '../src/trade/checkout/model.ts';

const offer = {
  id: 'summer', startsAt: '2026-05-01T00:00:00Z', endsAt: '2026-05-02T00:00:00Z',
  status: 'CLAIMED', kind: 'PERCENT', thresholdCents: 1000, value: 8500,
};
const now = Date.parse(offer.startsAt);
const group = { department: 'DAILY', items: [{ department: 'DAILY' }] };
const quote = { groups: [group], subtotalCents: 850, discountCents: 150, totalCents: 1450, quoteToken: 'quote' };

test('日用品仅可使用有效期内已领取的券或直接满减，不把运费计入门槛', () => {
  assert.ok(eligibleOffer(offer, quote, now));
  assert.equal(offerText(offer), '满 ¥10.00 8.5 折');
  assert.ok(!eligibleOffer(offer, quote, Date.parse(offer.endsAt)));
  assert.ok(!eligibleOffer({ ...offer, thresholdCents: 1001 }, quote, now));
  for (const status of ['AVAILABLE', 'USED', 'RESERVED', 'ENDED']) {
    assert.ok(!eligibleOffer({ ...offer, status }, quote, now));
  }
  assert.ok(eligibleOffer({ ...offer, kind: 'FULL_REDUCTION', status: 'AVAILABLE' }, quote, now));
  assert.ok(!dailyQuote({ groups: [{ ...group, items: [{ department: 'PRIVATE' }] }] }));
  assert.ok(!dailyQuote({ groups: [group, { department: 'OTC' }] }));
});

test('提交绑定活动和服务端报价，不接受自行传入折扣，未参与时沿用原字段', () => {
  const selection = { items: [{ skuId: 'daily', quantity: 1 }], fromCart: false };
  const address = { name: '', phone: '', province: '', city: '', district: '', detail: '' };
  const input = { privateConsent: false, otcConsent: false };
  const body = prepareOrder(selection, quote, address, input, offer.id);
  assert.equal(body.campaignId, offer.id);
  assert.equal(body.totalCents, quote.totalCents);
  assert.equal(body.quoteToken, quote.quoteToken);
  assert.ok(!('discountCents' in body));
  assert.ok(!('campaignId' in prepareOrder(selection, quote, address, input)));
});
