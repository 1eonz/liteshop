/** 只筛选本次展示资格。应付总额、折扣分摊和权益占用仍由服务端核准。 */
import type { MemberOffer, QuoteResponse } from '@liteshop/shared-types';
import { formatPrice } from '../../utils/display.ts';
import { memberWords } from '../../words/membership.ts';

/** 只有明确含商品的纯日用品订单允许参与权益选择，任何混合订单都不发活动请求。 */
export function dailyQuote(quote: QuoteResponse) {
  return quote.groups.length === 1 && quote.groups[0].department === 'DAILY'
    && quote.groups[0].items.length > 0 && quote.groups[0].items.every((item) => item.department === 'DAILY');
}

/** 过期、尚未开始或异常日期不展示为可领取。 */
export function availableNow(offer: MemberOffer, now = Date.now()) {
  return Date.parse(offer.startsAt) <= now && Date.parse(offer.endsAt) > now;
}

/** 满减活动直接选用，优惠券须先领取。门槛以未扣减的商品金额为准，不计运费。 */
export function eligibleOffer(offer: MemberOffer, quote: QuoteResponse, now = Date.now()) {
  if (!dailyQuote(quote) || !availableNow(offer, now)) return false;
  const before = quote.subtotalCents + (quote.discountCents ?? 0);
  if (before < offer.thresholdCents) return false;
  return offer.kind === 'FULL_REDUCTION' ? offer.status === 'AVAILABLE' : offer.status === 'CLAIMED';
}

/** 仅格式化活动规则，不在客户端预估折后应付。 */
export function offerText(offer: MemberOffer) {
  const threshold = offer.thresholdCents ? memberWords.threshold(formatPrice(offer.thresholdCents)) : '';
  return threshold + (offer.kind === 'PERCENT' ? memberWords.percent(offer.value) : memberWords.reduction(formatPrice(offer.value)));
}
