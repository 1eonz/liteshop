/** 客户端收窄当前店铺允许展示的入口，最终能否展示和交易仍由服务端逐步复核。 */
import type { Department, ProductResponse, ShopResponse, Sku } from '@liteshop/shared-types';

/** 每个经营开关独立决定相应的目录入口，普通日用品始终可浏览。 */
export function availableDepartments(shop: Pick<ShopResponse, 'otcEnabled' | 'privateEnabled'>) {
  const departments: Department[] = ['DAILY'];
  if (shop.privateEnabled) departments.push('PRIVATE');
  if (shop.otcEnabled) departments.push('OTC');
  return departments;
}

/** 可售性与数量上限分开处理。不因手动指定规格而开放药师离岗或停售商品。 */
export function quantityLimit(product: ProductResponse, sku: Sku, pharmacistOnDuty: boolean) {
  if (!product.available || (product.department === 'OTC' && !pharmacistOnDuty)) return 0;
  return Math.max(0, Math.min(sku.availableStock, product.maxPerOrder));
}

/** 仅首次进入优先选择有货规格。原规格缺货仍展示，若已从商品移除则等待买家重新选择。 */
export function currentSku(skus: Sku[], selected: string) {
  if (selected) return skus.find((item) => item.id === selected);
  return skus.find((item) => item.availableStock > 0) ?? skus[0];
}
