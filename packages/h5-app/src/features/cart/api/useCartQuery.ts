import { useQuery } from '@tanstack/react-query';
import { getCart } from '../../../service/cart';
import { useCartStore } from '../../../store/cart';
import { useSessionStore } from '../../../store/session';
import { toLocalCartItem } from '../model/cart-item';

export const cartQueryKey = (version: number) => ['cart', version] as const;

/** 购物车服务端状态查询，页面仅消费统一 Hook。 */
export function useCartQuery(enabled: boolean) {
  const version = useSessionStore((state) => state.version);
  return useQuery({
    queryKey: cartQueryKey(version),
    enabled,
    queryFn: ({ signal }) => getCart(signal),
  });
}

/** Authenticated cart has one owner: Query cache. Guest items cannot shadow server data. */
export function useCart() {
  const authenticated = useSessionStore((state) => Boolean(state.accessToken));
  const localLines = useCartStore((state) => state.lines);
  const query = useCartQuery(authenticated);
  return { authenticated, query, items: authenticated ? query.data?.items ?? [] : localLines.map(toLocalCartItem) };
}
