import type { ApiEnvelope, CartItem, CartItemInput, CartResponse } from '@liteshop/shared-types';
import { httpClient } from './http';

/** 读取服务端购物车。 */
export async function getCart(signal?: AbortSignal): Promise<CartResponse> {
  const response = await httpClient.get<ApiEnvelope<CartResponse>>('/cart', { signal });
  return response.data.data;
}

/** 添加购物车项，写操作由调用方负责防抖。 */
export async function addCartItem(input: CartItemInput): Promise<CartItem> {
  const response = await httpClient.post<ApiEnvelope<{ item: CartItem }>>('/cart/items', input);
  return response.data.data.item;
}

export async function updateCartItem(skuId: number, input: CartItemInput): Promise<CartItem> {
  const response = await httpClient.put<ApiEnvelope<{ item: CartItem }>>(
    `/cart/items/${skuId}`,
    input,
  );
  return response.data.data.item;
}

export async function removeCartItem(skuId: number): Promise<void> {
  await httpClient.delete<ApiEnvelope<{ removed: boolean }>>(`/cart/items/${skuId}`);
}
