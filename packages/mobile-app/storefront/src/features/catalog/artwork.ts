/** 目录、购物车、报价和原单共用本店核准图。随包路径与订单响应中的上传图分开校验，禁止外链。 */
import type { CartResponse, Department, ProductSummary, ProductsResponse } from '@liteshop/shared-types';
import { useBuyer } from '../../store/session.ts';
import { catalogWords } from '../../words/catalog.ts';
import { uploadedPicture } from './uploadedPicture.ts';

/** 任何取图位置都须同时给出监管类目和商品素材键。 */
type ProductPicture = Pick<ProductSummary, 'department' | 'imageKey' | 'imageData'>;

const UPLOADED_KEY = /^img_[0-9a-f]{32}$/;
// v2.5 的单次协商上限。键仅来自本次刷新的原查询，不跨页合并。
const MAX_KNOWN_IMAGES = 12;

/** 本店上传图只随当前范围的响应到达，不另建跨店图片缓存。撤回声明后历史原单也不能加载私密图。 */
export function productArt({ department, imageKey, imageData }: ProductPicture): string | undefined {
  const { shop, pass } = useBuyer.getState();
  if (department === 'PRIVATE' && (!pass || !(Date.parse(pass.expiresAt) > Date.now()))) return;
  if (UPLOADED_KEY.test(imageKey)) return uploadedPicture(imageData);
  return __STORE_ARTWORK__[shop + ':' + department + ':' + imageKey];
}

/** 从同一查询的成功快照选出仍持有的日用品上传图。临时索引仅供本次请求使用，禁止跨查询保存。 */
export function knownDailyImages(previous?: ProductsResponse) {
  const images = new Map<string, string>();
  for (const { department, imageKey, imageData } of previous?.list ?? []) {
    if (department !== 'DAILY' || !UPLOADED_KEY.test(imageKey) || images.has(imageKey)) continue;
    if (imageData && uploadedPicture(imageData)) images.set(imageKey, imageData);
    if (images.size === MAX_KNOWN_IMAGES) break;
  }
  return images;
}

/** 仅补服务端明确省略的同键日用品图。缺字段、换图和损坏内容都交给现有缺图处理，不复用旧商品资料。 */
export function restoreDailyImages(products: ProductsResponse, images: ReadonlyMap<string, string>): ProductsResponse {
  if (!images.size) return products;
  const list = products.list.map((item) => {
    if (item.department !== 'DAILY' || item.imageData !== '') return item;
    const imageData = images.get(item.imageKey);
    return imageData ? { ...item, imageData } : item;
  });
  return { ...products, list };
}

/** 购买范围比历史订单更窄，关闭专区后不能借查单时的声明恢复销售。 */
function openSection(department: Department) {
  const { access, pass } = useBuyer.getState();
  if (department === 'DAILY') return true;
  if (department === 'OTC') return Boolean(access?.otcEnabled);
  return department === 'PRIVATE' && access?.privateEnabled && pass && Date.parse(pass.expiresAt) > Date.now();
}

/** 未核准的随包图或无效的上传图均不开放选购，历史订单不依赖图片决定售后资格。 */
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

/** 缺图或无权行只保留可删除的最低限度引用，不复制 imageData。旧服务已隐藏的行保留原来的受阻原因。 */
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
