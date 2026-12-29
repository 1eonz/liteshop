/** 我的页面展开后显示本人渠道偏好和中性站内记录。只向原单页传递订单引用，由原单再次核验资格。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import type { ServiceNotice } from '@liteshop/shared-types';
import { errorText } from '../../../api/protocol';
import { Notice, Waiting } from '../../../components/Feedback';
import Pagination from '../../../components/Pagination';
import ShopButton from '../../../components/ShopButton';
import { openScene } from '../../../navigation';
import { localTime } from '../../../utils/display';
import { feedback } from '../../../words/feedback';
import { notificationWords as words } from '../../../words/notifications';
import { useNotifications } from '../useNotifications';

// 个人页要为切店和退出保留可达的路径，最多五条一页，翻页不重新请求。
const PAGE_SIZE = 5;

/** 消息来自同一次授权查询，不携带商品、联系方式或召回批号。 */
interface NoticeHistoryProps {
  records: ServiceNotice[];
}

/** 用户主动查阅原单才打开详情。记录缩短时回到最后有效页。 */
function NoticeHistory({ records }: NoticeHistoryProps) {
  const [selectedPage, setPage] = useState(1);
  if (!records.length) return <Text className="shop-note">{words.empty}</Text>;
  const page = Math.min(selectedPage, Math.ceil(records.length / PAGE_SIZE));
  return (
    <View>
      <Text className="shop-subtitle">{words.records}</Text>
      {records.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((item) => (
        <View key={item.id} className="shop-section">
          <View className="shop-row">
            <Text>{words.kind[item.kind]}</Text>
            <Text className="shop-note">{localTime(item.createdAt)}</Text>
          </View>
          <View className="shop-row">
            <Text className="shop-note">
              {words.delivery(words.state[item.subscriptionState], words.state[item.smsState])}
            </Text>
            <ShopButton variant="plain" onClick={() => openScene('order', item.orderId)}>
              {words.view}
            </ShopButton>
          </View>
        </View>
      ))}
      <Pagination page={page} size={PAGE_SIZE} total={records.length} onChange={setPage} />
    </View>
  );
}

/** 收起时销毁记录和读取，正在保存时须等待结果，整页退登始终可用。 */
interface ServiceInboxProps {
  onClose: () => void;
}

/** 每个开启、撤销按钮只提交该渠道变化，默认拒绝不产生授权请求。正式环境不开放模拟订阅。 */
export default function ServiceInbox({ onClose }: ServiceInboxProps) {
  const { inbox, saving, busy, error, toggle, reload } = useNotifications();
  const data = inbox.isSuccess ? inbox.data : undefined;
  const declined = data && !data.subscribe && !data.sms;
  return (
    <View className="shop-stack">
      <View className="shop-row">
        <Text className="shop-subtitle">{words.title}</Text>
        <ShopButton variant="plain" loading={inbox.isFetching} disabled={saving} onClick={reload}>
          {feedback.refresh}
        </ShopButton>
        <ShopButton variant="plain" disabled={saving} onClick={onClose}>
          {words.close}
        </ShopButton>
      </View>
      {inbox.isPending && <Waiting />}
      {inbox.isError && <Notice text={errorText(inbox.error)} onRetry={reload} retrying={busy} />}
      {data && (
        <>
          <Text>{__LOCAL_SIMULATION__ ? words.simulation : words.unavailable}</Text>
          <Text className="shop-note">{words.purpose}</Text>
          <Text className="shop-subtitle" aria-live="polite">
            {words.channels(data.subscribe, data.sms)}
          </Text>
          <View className="shop-actions">
            {(__LOCAL_SIMULATION__ || data.subscribe) && (
              <ShopButton variant="soft" disabled={busy} onClick={() => toggle('subscribe')}>
                {data.subscribe ? words.withdraw : words.subscribe}
              </ShopButton>
            )}
            {(__LOCAL_SIMULATION__ || data.sms) && (
              <ShopButton variant="soft" disabled={busy} onClick={() => toggle('sms')}>
                {data.sms ? words.stopSms : words.sms}
              </ShopButton>
            )}
            {__LOCAL_SIMULATION__ && declined && (
              <ShopButton variant="plain" disabled={busy} onClick={onClose}>
                {words.skip}
              </ShopButton>
            )}
          </View>
          {saving && (
            <Text className="shop-note" aria-live="polite">
              {feedback.loading}
            </Text>
          )}
          <Notice text={error} onRetry={reload} retrying={busy} />
          <NoticeHistory records={data.list} />
        </>
      )}
    </View>
  );
}
