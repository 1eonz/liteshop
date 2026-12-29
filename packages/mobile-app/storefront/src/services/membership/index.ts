/** 本人权益只在本店有效。渠道身份、请求号与过期处理统一经过交易传输层。 */
import type { MembershipUpdate } from '@liteshop/shared-types';
import { createClient, intentHeader, write } from '../../api/client';

export const membershipService = {
  /** 每次打开读取服务器最新状态，不使用本地累计的积分或领券数。 */
  read(signal?: AbortSignal) {
    return createClient(signal)('getMembership', {});
  },
  /** 同一加入、退出或领取意图的断线重试沿用原操作编号。 */
  update(body: MembershipUpdate, id: string) {
    return write('updateMembership', { header: intentHeader(id), body });
  },
};
