/** 结算条件检查以本次报价为准，不由总金额、商品名称或其他组的同意推断资格。 */
import type { Address, OrderCreate, QuoteResponse } from '@liteshop/shared-types';
import type { Selection } from '../../store/session';
import { cleanAddress } from '../../features/address/model.ts';

/** 为每一类确认保留独立的勾选状态，改地址或刷新报价后重新确认。 */
export interface Consents {
  privateConsent: boolean;
  otcConsent: boolean;
}

/** 精确判断服务端要求的声明是否全部提交。 */
export function hasConsents(quote: QuoteResponse, input: Consents) {
  return (!quote.requiresOtcConsent || input.otcConsent)
    && (!quote.requiresPrivateConsent || input.privateConsent);
}

/** 保留服务端报价令牌和总额，只传本次选择的 SKU 与数量，不允许前端重新定价。 */
export function prepareOrder(
  selection: Selection, quote: QuoteResponse, address: Address, input: Consents, campaignId?: string,
): OrderCreate {
  return {
    // 只传入本次报价时选择的活动标识，不回传可自行修改的折扣金额。
    ...(campaignId ? { campaignId } : {}),
    items: selection.items,
    fromCart: selection.fromCart,
    address: cleanAddress(address),
    quoteToken: quote.quoteToken,
    totalCents: quote.totalCents,
    privateConsent: quote.requiresPrivateConsent && input.privateConsent,
    otcConsent: quote.requiresOtcConsent && input.otcConsent,
  };
}
