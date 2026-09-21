import { afterEach, describe, expect, it } from 'vitest';
import { useCartStore } from './cart';

describe('购物车本地状态', () => {
  afterEach(() => {
    useCartStore.getState().clear();
  });

  it('访客商品加购累计数量，更新和删除只影响指定 SKU', () => {
    const line = { skuId: 7, quantity: 2, priceCents: 1999 };
    useCartStore.getState().addLine(line);
    useCartStore.getState().addLine(line);
    useCartStore.getState().addLine({ skuId: 8, quantity: 1, priceCents: 500 });
    expect(useCartStore.getState().lines[0]?.quantity).toBe(4);
    useCartStore.getState().updateLine(line.skuId, 3);
    expect(useCartStore.getState().lines[0]?.quantity).toBe(3);
    useCartStore.getState().removeLine(line.skuId);

    expect(useCartStore.getState().lines).toEqual([{ skuId: 8, quantity: 1, priceCents: 500 }]);
  });
});
