/** 购物车选中状态从服务端行派生。受阻项永远不参与预估价与后续报价。 */
import type { CartLine, LineInput } from '@liteshop/shared-types';

/** 可操作条件按当前页和当前会话计算。confirmed 要求读取成功且上次变更没有待核对错误。 */
interface CartActivity {
  active: boolean;
  reading: boolean;
  writing: boolean;
  navigating: boolean;
  confirmed: boolean;
}

/** 写入结果不明时只开放重新读取，不能按旧件数继续下单或发起其他写入。 */
export function cartAvailability({ active, reading, writing, navigating, confirmed }: CartActivity) {
  const idle = active && !reading && !writing && !navigating;
  return { disabled: !idle || !confirmed, canReload: idle && !confirmed };
}

/** 同一商品跨规格按件数累计，不把名称相同的不同商品合并。只含当前能看见的行。 */
interface ProductSelection {
  productId: string;
  title: string;
  count: number;
  limit: number;
}

/** 报价前给出可修正的数量提示。授权受阻、未勾选或明细已裁剪的行均不得出现在文案内。 */
export function productLimitConflicts(lines: CartLine[], excluded: string[]) {
  const groups = new Map<string, ProductSelection>();
  for (const line of lines) {
    if (line.blockedReason || !line.productId || !line.title || excluded.includes(line.skuId)) continue;
    const group = groups.get(line.productId);
    if (group) {
      group.count += line.quantity;
      // 同次响应通常只有一种商品上限。若跨规格资料不一致，先按较小的限制提醒，最终由服务端裁定。
      group.limit = Math.min(group.limit, line.maxPerOrder);
    } else {
      groups.set(line.productId, {
        productId: line.productId, title: line.title, count: line.quantity, limit: line.maxPerOrder,
      });
    }
  }
  return Array.from(groups.values()).filter((group) => group.count > group.limit);
}

/** 仅阻止药师离岗时的药品编辑。可见但数量超限的行仍应允许减量，移除由独立按钮处理。 */
export function isOtcEditBlocked(line: Pick<CartLine, 'department'>, pharmacistOnDuty: boolean) {
  return line.department === 'OTC' && !pharmacistOnDuty;
}

/** 按不同规格数判断全选，不能用件数代替。已选两件同款不代表已选两种规格。 */
export function cartCheckState(selected: number, available: number): boolean | 'mixed' {
  if (!available || !selected) return false;
  return selected === available || 'mixed';
}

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
