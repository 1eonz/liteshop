/** 客户端收窄当前店铺允许展示的入口，最终能否展示和交易仍由服务端逐步复核。 */
import type { Department, ProductResponse, ShopResponse, Sku } from '@liteshop/shared-types';
import { catalogWords } from '../../words/catalog.ts';

// 普通列表一次传两行双列商品。每张上传图最多 32 KiB Base64，单批图像字段最多 128 KiB。
const CATALOG_PAGE_SIZE = 4;

/** 首页陈列只取首批。普通搜索和分类逐页请求，避免把全部上传图随首次查询发到移动端。 */
export function catalogBatch(requestedPage: number, featured?: boolean, gridCount?: number) {
  if (gridCount !== undefined) return { page: 1, size: gridCount, paginated: false };
  if (featured) return { page: 1, size: CATALOG_PAGE_SIZE, paginated: false };
  return { page: requestedPage, size: CATALOG_PAGE_SIZE, paginated: true };
}

/** 只传筛选条件是否存在，不需要关键词原文、分组名和任何买家身份信息。 */
interface EmptyCatalogFilters {
  page: number;
  hasSearch: boolean;
  hasGroup: boolean;
  hasDepartment: boolean;
}

/** 空态的文案和按钮成对返回，页面根据明确的动作类型执行筛选重置或当前目录重读。 */
interface CatalogRecovery {
  action: 'first' | 'clear' | 'groups' | 'reload';
  title: string;
  description: string;
  label: string;
}

/** 只为已成功读取、没有商品且未缺图的目录选择恢复动作。一次仅撤销一层筛选，始终保留所属监管类目。 */
export function catalogRecovery({ page, hasSearch, hasGroup, hasDepartment }: EmptyCatalogFilters): CatalogRecovery {
  if (page > 1) {
    // 下架可能使原末页消失，先回第一页确认同一组结果，不擅自清空筛选。
    return { action: 'first', title: catalogWords.pageEmpty, description: catalogWords.pageHint, label: catalogWords.firstPage };
  }
  if (hasSearch) {
    return { action: 'clear', title: catalogWords.none, description: catalogWords.noneHint, label: catalogWords.clearSearch };
  }
  if (hasGroup) {
    return { action: 'groups', title: catalogWords.groupEmpty, description: catalogWords.groupHint, label: catalogWords.showGroups };
  }
  return {
    action: 'reload', title: hasDepartment ? catalogWords.noDepartmentItems : catalogWords.noStoreItems,
    description: catalogWords.reloadHint, label: catalogWords.reload,
  };
}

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
