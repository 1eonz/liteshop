/** 收货地址簿只在买家主动保存时写入，单次结算手填地址不调用保存操作。 */
import type { AddressUpdate } from '@liteshop/shared-types';
import { createClient, intentHeader, write } from '../../api/client';

export const addressService = {
  /** 只加载本店当前用户的地址。 */
  list(signal?: AbortSignal) {
    return createClient(signal)('listAddresses', {});
  },
  /** 根据正在编辑的地址标识区分新增和修改，两者使用同一份经过校验的完整字段。 */
  save(addressId: string | undefined, body: AddressUpdate, id: string) {
    const header = intentHeader(id);
    if (addressId) return write('updateAddress', { path: { addressId }, body, header });
    return write('createAddress', { header, body });
  },
  /** 删除地址簿项目不反向改写订单快照。 */
  remove(addressId: string, id: string) {
    return write('deleteAddress', { path: { addressId }, header: intentHeader(id) });
  },
};
