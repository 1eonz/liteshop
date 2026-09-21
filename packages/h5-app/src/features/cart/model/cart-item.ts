import type { CartItem } from '@liteshop/shared-types';
import type { CartLine } from '../../../store/cart';
import { messages } from '../../../i18n/messages';

/** 把未登录用户的本地购物车行转换成统一展示模型。 */
export function toLocalCartItem(line: CartLine): CartItem {
  return {
    id: line.skuId,
    skuId: line.skuId,
    skuCode: '',
    name: messages.skuName(line.skuId),
    priceCents: line.priceCents,
    quantity: line.quantity,
    specs: {},
    stale: false,
  };
}

export function cartItemName(item: CartItem): string {
  return item.name || messages.skuName(item.skuId);
}
