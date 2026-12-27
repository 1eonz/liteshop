/** 目录、购物车、报价和原单共用当前门店的随包核准素材。路径独立于服务端，不解释 URL。 */
import type { CartResponse, Department, ProductSummary, ProductsResponse } from '@liteshop/shared-types';
import { useBuyer } from '../../store/session.ts';
import { catalogWords } from '../../words/catalog.ts';

/** 任何取图位置都须同时给出监管类目和商品素材键。 */
type ProductPicture = Pick<ProductSummary, 'department' | 'imageKey'>;

/** 已获准的原单历史明细可继续看已打包的图，过期或未声明时不会加载私密图。 */
export function productArt({ department, imageKey }: ProductPicture): string | undefined {
  const { shop, pass } = useBuyer.getState();
  if (department === 'PRIVATE' && (!pass || !(Date.parse(pass.expiresAt) > Date.now()))) return;
  return __STORE_ARTWORK__[shop + ':' + department + ':' + imageKey];
}

/** 购买范围比历史订单更窄，关闭专区后不能借查单时的声明恢复销售。 */
function openSection(department: Department) {
  const { access, pass } = useBuyer.getState();
  if (department === 'DAILY') return true;
  if (department === 'OTC') return Boolean(access?.otcEnabled);
  return department === 'PRIVATE' && access?.privateEnabled && pass && Date.parse(pass.expiresAt) > Date.now();
}

/** 新商品未随本包核准时暂不开放选购，避免旧客户端误配同名商品或不同类目的插图。 */
export function canDisplayProduct(item: ProductPicture) {
  return Boolean(openSection(item.department) && productArt(item));
}

/** 缓存前区分两种过滤。越权行不泄漏统计，已获准但当前包未包含的新图仅跳过该行，仍能翻到下一页。 */
export function visibleCatalog(products: ProductsResponse, department?: Department, categoryId?: string) {
  const relevant = (value: Department) => (!department || value === department) && openSection(value);
  const categories = products.categories?.filter((item) => item.active && relevant(item.department));
  const permitted = products.list.filter((item) => relevant(item.department)
    && (!categoryId || (item.categoryId === categoryId && categories?.some((group) => group.id === categoryId))));
  const list = permitted.filter(canDisplayProduct);
  const exceeded = permitted.length !== products.list.length;
  return {
    ...products, categories, list, total: exceeded ? list.length : products.total,
    missingArtwork: !exceeded && permitted.length > list.length,
  };
}

/** 缺图或无权行只保留可删除的最低限度引用，旧服务已隐藏的行保留原来的受阻原因。 */
export function visibleCart(cart: CartResponse): CartResponse {
  return { items: cart.items.map((line) => {
    if (canDisplayProduct(line)) return line;
    return {
      skuId: line.skuId, quantity: line.quantity, department: line.department,
      productId: '', imageKey: '', title: '', skuLabel: '', priceCents: 0, availableStock: 0, maxPerOrder: 0,
      blockedReason: (!line.productId && line.blockedReason) || catalogWords.refreshProduct,
    };
  }) };
}
