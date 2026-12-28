/** 目录、购物车、报价和原单共用本店核准图。随包路径与订单响应中的上传图分开校验，禁止外链。 */
import type { CartResponse, Department, ProductSummary, ProductsResponse } from '@liteshop/shared-types';
import { useBuyer } from '../../store/session.ts';
import { catalogWords } from '../../words/catalog.ts';

/** 任何取图位置都须同时给出监管类目和商品素材键。 */
type ProductPicture = Pick<ProductSummary, 'department' | 'imageKey' | 'imageData'>;

// 服务端已核验并重编码像素。小程序无须依赖浏览器的 atob，也不必把整张图再复制成字节数组。
const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const MAX_JPEG_CHARACTERS = 32768;

/** 只接受标准 Base64、JPEG 起始 FF D8 FF 与结束 FF D9。合法标记但像素损坏时由图片控件给出占位。 */
function uploadedPicture(data?: string) {
  if (typeof data !== 'string' || data.length > MAX_JPEG_CHARACTERS || data.length % 4
    || !/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(data)) return;
  // 每个等号对应末尾两个零填充位。最后四个有效字符携带 24 位，足够同时核对结束标记和填充。
  const end = data.replace(/=+$/, '');
  const paddingBits = (data.length - end.length) * 2;
  let suffix = 0;
  for (const character of end.slice(-4)) suffix = (suffix << 6) | BASE64_ALPHABET.indexOf(character);
  const mask = (1 << (16 + paddingBits)) - 1;
  if ((suffix & mask) !== (0xffd9 << paddingBits)) return;
  return 'data:image/jpeg;base64,' + data;
}

/** 本店上传图只随当前范围的响应到达，不另建跨店图片缓存。撤回声明后历史原单也不能加载私密图。 */
export function productArt({ department, imageKey, imageData }: ProductPicture): string | undefined {
  const { shop, pass } = useBuyer.getState();
  if (department === 'PRIVATE' && (!pass || !(Date.parse(pass.expiresAt) > Date.now()))) return;
  if (/^img_[0-9a-f]{32}$/.test(imageKey)) return uploadedPicture(imageData);
  return __STORE_ARTWORK__[shop + ':' + department + ':' + imageKey];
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
