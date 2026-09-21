import type { QueryClient } from '@tanstack/react-query';
import { CanceledError } from 'axios';
import type { CartItemInput, CartResponse } from '@liteshop/shared-types';
import { addCartItem, removeCartItem, updateCartItem } from '../../../service/cart';
import { useCartStore } from '../../../store/cart';
import { useSessionStore } from '../../../store/session';
import { cartQueryKey } from './useCartQuery';

export type CartCommand = { type: 'add' | 'update'; input: CartItemInput } | { type: 'remove'; skuId: number };

/** Commit successful writes only; failures preserve visible quantities and selection. */
export async function runCartCommand(client: QueryClient, command: CartCommand): Promise<void> {
  const session = useSessionStore.getState();
  if (!session.accessToken) {
    const cart = useCartStore.getState();
    if (command.type === 'add') cart.addLine(command.input);
    else if (command.type === 'update') cart.updateLine(command.input.skuId, command.input.quantity);
    else cart.removeLine(command.skuId);
    return;
  }
  const key = cartQueryKey(session.version);
  const item = command.type === 'remove'
    ? await removeCartItem(command.skuId)
    : command.type === 'add' ? await addCartItem(command.input) : await updateCartItem(command.input.skuId, command.input);
  if (session.version !== useSessionStore.getState().version) throw new CanceledError();
  await client.cancelQueries({ queryKey: key });
  if (session.version !== useSessionStore.getState().version) throw new CanceledError();
  client.setQueryData<CartResponse>(key, (current) => {
    if (!current) return current;
    if (command.type === 'remove') return { items: current.items.filter((line) => line.skuId !== command.skuId) };
    if (!item) return current;
    const exists = current.items.some((line) => line.skuId === item.skuId);
    return { items: exists ? current.items.map((line) => line.skuId === item.skuId ? item : line) : [...current.items, item] };
  });
  void client.invalidateQueries({ queryKey: key });
}
