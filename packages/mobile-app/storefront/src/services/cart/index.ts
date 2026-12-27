/** 所有购物车写入均返回经服务端复核的完整列表，避免本地乐观更新与可售范围冲突。 */
import type { CartItemUpdate } from '@liteshop/shared-types';
import { createClient, intentHeader, write } from '../../api/client';
import { visibleCart } from '../../features/catalog/artwork';

export const cartService = {
  /** 返回允许购买的行与保留删除入口的受阻行。 */
  read(signal?: AbortSignal) {
    return createClient(signal)('getCart', {}).then(visibleCart);
  },
  /** ADD 是本次增量，SET 是绝对数量，调用方按意图保持同一请求标识。 */
  set(skuId: string, body: CartItemUpdate, id: string) {
    return write('setCartItem', { path: { skuId }, header: intentHeader(id), body }).then(visibleCart);
  },
  /** 使用行内最小引用删除，在受限标题不可见时同样可用。 */
  remove(skuId: string, id: string) {
    return write('deleteCartItem', { path: { skuId }, header: intentHeader(id) }).then(visibleCart);
  },
};
