/** 已报价清单的只读复核。使用原商品引用核对可见性与可售量，不重新计费，也不传递地址和报价凭据。 */
import type { OrderLine, ProductResponse, QuoteResponse } from '@liteshop/shared-types';
import { StoreError } from '../../api/protocol.ts';

/** 每批最多读取四个不同商品，避免多规格购物车占满小程序请求并发，给门店和用户主动操作保留空间。 */
const READ_BATCH_SIZE = 4;

/** 原报价同一商品的所有规格共享购买上限。任何一个旧规格失效都需要买家重新核算整单。 */
function matchesProduct(product: ProductResponse, lines: OrderLine[]) {
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  if (!product.available || count > product.maxPerOrder) return false;
  return lines.every((line) => {
    const sku = product.skus.find((item) => item.id === line.skuId);
    return product.id === line.productId && product.department === line.department
      && product.title === line.title && product.imageKey === line.imageKey
      && (line.returnPolicy === undefined || product.returnPolicy === line.returnPolicy)
      && sku?.label === line.skuLabel && sku.priceCents === line.priceCents && sku.availableStock >= line.quantity;
  });
}

/** 只读当前报价引用的商品，同一商品多个规格只发一次 GET。下架与撤权都撤回报价，断网则让上层保留草稿并重试。 */
export async function checkQuoteItems(quote: QuoteResponse, read: (id: string) => Promise<ProductResponse>) {
  const products = new Map<string, OrderLine[]>();
  for (const group of quote.groups) {
    for (const line of group.items) {
      const lines = products.get(line.productId) ?? [];
      lines.push(line);
      products.set(line.productId, lines);
    }
  }
  const entries = Array.from(products);
  for (let offset = 0; offset < entries.length; offset += READ_BATCH_SIZE) {
    const batch = entries.slice(offset, offset + READ_BATCH_SIZE);
    const results = await Promise.all(batch.map(async ([id, lines]) => {
      try {
        return matchesProduct(await read(id), lines);
      } catch (error) {
        // 服务端用同一个 404 隐藏下架与无权访问的区别，客户端不得据此提示具体受限商品。
        if (error instanceof StoreError && (error.status === 404 || error.status === 403)) return false;
        throw error;
      }
    }));
    if (results.includes(false)) return false;
  }
  return entries.length > 0;
}
