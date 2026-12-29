/** 仅在本店当前买家打开通知区时读取。修改和重新查询共用一份快照，不保留失败的乐观授权。 */
import { useQuery } from '@tanstack/react-query';
import type { NotificationUpdate } from '@liteshop/shared-types';
import { queryClient } from '../../api/query';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { usePageReadable } from '../../hooks/usePageActive';
import { notificationService } from '../../services/notifications';
import { useBuyer } from '../../store/session';

/** 用当前偏好与修订号提交单渠道变更。出现版本冲突时允许重读，不能用旧选择自动覆盖他端撤销。 */
export function useNotifications() {
  const scope = useBuyer((state) => state.scope);
  const active = usePageReadable();
  const key = ['buyer', scope, 'notifications'];
  const inbox = useQuery({
    queryKey: key,
    enabled: active,
    queryFn: ({ signal }) => notificationService.inbox(signal),
  });
  // 两个渠道可能依次操作。靠同步提交锁和修订号防重，上一项确认后允许立即切换另一项。
  const write = useDebounceAction(notificationService.update, 0);
  const busy = write.busy || inbox.isFetching;

  /** 先用确认结果替换当前快照。取回的可能是幂等重试后的最新偏好，不能假定本次意图一定生效。 */
  function toggle(channel: keyof Pick<NotificationUpdate, 'subscribe' | 'sms'>) {
    if (busy || !active || !inbox.isSuccess) return;
    const { revision, subscribe, sms } = inbox.data;
    if (!__LOCAL_SIMULATION__ && !inbox.data[channel]) return;
    const body = { revision, subscribe, sms, [channel]: !inbox.data[channel] };
    void write.run(body).then((result) => {
      if (!result || scope !== useBuyer.getState().scope) return;
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, result);
    });
  }

  /** 重读仅获取偏好和最新消息；写入失败后由本人核对当前状态，再选择是否重试。 */
  function reload() {
    if (!active || busy) return;
    write.clearError();
    // 刷新和错误提示都能触发读取。同一帧的第二次点击只等待已发出的那一轮。
    void inbox.refetch({ cancelRefetch: false });
  }

  return { inbox, busy, saving: write.busy, error: write.error, reload, toggle };
}
