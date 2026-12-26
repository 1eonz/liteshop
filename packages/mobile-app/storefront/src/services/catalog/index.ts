/** 商品目录和规格均由服务端按当前店铺、授权与经营规则裁剪。 */
import type { ApiRequest } from '@liteshop/shared-types';
import { createClient } from '../../api/client';

export const catalogService = {
  /** 传入原始搜索词，由请求层编码。分页从 1 开始。 */
  list(query: ApiRequest<'listProducts'>['query'], signal?: AbortSignal) {
    return createClient(signal)('listProducts', { query });
  },
  /** 查不可见商品会失败，禁止回退到旧列表数据。 */
  detail(productId: string, signal?: AbortSignal) {
    return createClient(signal)('getProduct', { path: { productId } });
  },
};
