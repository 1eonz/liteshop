/** 本店买家的站内事件与服务通知选择。只传授权渠道和版本，不读取地址簿或手机号。 */
import type { NotificationUpdate } from '@liteshop/shared-types';
import { createClient, intentHeader, write } from '../../api/client';

export const notificationService = {
  /** 只在用户打开通知区后读取最近事件，关闭时跟随查询取消。 */
  inbox(signal?: AbortSignal) {
    return createClient(signal)('getNotifications', {});
  },
  /** 两个渠道共用一次修订，重试同一选择沿用原请求号。 */
  update(body: NotificationUpdate, requestId: string) {
    return write('updateNotifications', { body, header: intentHeader(requestId) });
  },
};
