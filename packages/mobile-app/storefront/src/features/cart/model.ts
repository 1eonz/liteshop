/** 购物车选中状态从服务端行派生。受阻项永远不参与预估价与后续报价。 */
import type { CartLine, LineInput } from '@liteshop/shared-types';

/** 以排除集合记录用户取消的勾选，默认选中当前全部可结算行，清空或换店后重新生成。 */
export function summarizeCart(lines: CartLine[], excluded: string[]) {
  const items: LineInput[] = [];
  let cents = 0;
  let count = 0;
  for (const line of lines) {
    if (line.blockedReason || excluded.includes(line.skuId)) continue;
    items.push({ skuId: line.skuId, quantity: line.quantity });
    count += line.quantity;
    cents += line.priceCents * line.quantity;
  }
  return { items, cents, count };
}
