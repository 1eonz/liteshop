/** 地址簿与确认页按同一门店和登录代次查询，地址变更后精确失效。 */
import { useQuery } from '@tanstack/react-query';
import { useBuyer } from '../../store/session';
import { usePageReadable } from '../../hooks/usePageActive';
import { addressService } from '../../services/address';

/** 登录有效时才加载，不缓存到磁盘。 */
export function useAddresses() {
  const { scope, session } = useBuyer();
  const active = usePageReadable();
  return useQuery({
    queryKey: ['buyer', scope, 'addresses'],
    queryFn: ({ signal }) => addressService.list(signal),
    enabled: active && Boolean(session),
  });
}
