import type { QueryClient } from '@tanstack/react-query';
import type { CartResponse, OrderCreateRequest } from '@liteshop/shared-types';
import { CanceledError } from 'axios';
import { createOrder } from '../../../service/orders';
import { removeCartItem } from '../../../service/cart';
import { useSessionStore } from '../../../store/session';
import { cartQueryKey } from '../../cart/api/useCartQuery';

/** Order creation is committed before best-effort cart cleanup; cleanup cannot undo an order. */
export async function submitCheckout(client: QueryClient, input: OrderCreateRequest, requestId: string) {
  const version = useSessionStore.getState().version;
  const order = await createOrder(input, requestId);
  if (version !== useSessionStore.getState().version) throw new CanceledError();
  const results = await Promise.allSettled(input.items.map((item) => removeCartItem(item.skuId)));
  if (version !== useSessionStore.getState().version) throw new CanceledError();
  const removedIds = new Set(input.items.filter((_, index) => results[index]?.status === 'fulfilled').map((item) => item.skuId));
  const key = cartQueryKey(version);
  await client.cancelQueries({ queryKey: key });
  if (version !== useSessionStore.getState().version) throw new CanceledError();
  client.setQueryData<CartResponse>(key, (cart) => cart ? { items: cart.items.filter((item) => !removedIds.has(item.skuId)) } : cart);
  void client.invalidateQueries({ queryKey: key });
  void client.invalidateQueries({ queryKey: ['orders'] });
  client.setQueryData(['order', order.id], order);
  return { order, cleanupFailed: results.some((result) => result.status === 'rejected') };
}
