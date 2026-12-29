/** 商品目录和规格均由服务端按当前店铺、授权与经营规则裁剪。 */
import type { ApiRequest, ProductsResponse } from '@liteshop/shared-types';
import { createClient } from '../../api/client';
import { StoreError } from '../../api/protocol';
import { publicDepartment, publicProducts } from '../../platform/catalogAccess';
import { useBuyer } from '../../store/session';
import { catalogWords } from '../../words/catalog';
import { canDisplayProduct, knownDailyImages, restoreDailyImages, visibleCatalog } from '../../features/catalog/artwork';

export const catalogService = {
  /** 分页从 1 开始。同页刷新才有快照，图键由实际持有的日用品图决定，首次读取不发送空串。 */
  list(query: ApiRequest<'listProducts'>['query'], signal?: AbortSignal, previous?: ProductsResponse) {
    const images = knownDailyImages(previous);
    const knownImages = images.size ? Array.from(images.keys()).join(',') : undefined;
    return createClient(signal)('listProducts', { query: { ...query, knownImages } }).then((products) => {
      // 正式 H5 的搜索与分类共用同一公开范围，避免异常响应将其他渠道的商品带进缓存。
      const allowed = __PUBLIC_BROWSE_ONLY__
        ? publicProducts(products, Boolean(useBuyer.getState().access?.otcEnabled)) : products;
      return visibleCatalog(restoreDailyImages(allowed, images), query?.department, query?.categoryId);
    });
  },
  /** 查不可见商品会失败，禁止回退到旧列表数据。 */
  detail(productId: string, signal?: AbortSignal) {
    return createClient(signal)('getProduct', { path: { productId } }).then((product) => {
      // 商品码和直链不携带类目。即使上游误返回受限记录，也与普通下架商品使用相同的不可见提示。
      const publicAccess = publicDepartment(product.department, Boolean(useBuyer.getState().access?.otcEnabled));
      if (product.id !== productId || !canDisplayProduct(product) || (__PUBLIC_BROWSE_ONLY__ && !publicAccess)) {
        throw new StoreError(catalogWords.notPublic, 404);
      }
      return product;
    });
  },
};
