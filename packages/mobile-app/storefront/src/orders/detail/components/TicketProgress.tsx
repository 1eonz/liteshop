/** 买家原单的售后记录。分别展示客服答复、仓配实收和资金进度，只有渠道确认后才能标记已退款。 */
import { Text, View } from '@tarojs/components';
import type { OrderResponse, TicketResponse } from '@liteshop/shared-types';
import ShopButton from '../../../components/ShopButton';
import { orderWords } from '../../../words/orders';
import { localTime } from '../../../utils/display';

/** 手动查询只读取原单。退款未决的主动渠道查证仍由同页支付组件处理。 */
interface TicketProgressProps {
  order: OrderResponse;
  onRefresh: () => void;
  refreshing: boolean;
}

/** 实收节点只消费该工单的服务端快照，不根据其他工单推断当前处理进度。 */
interface ReturnProgressProps {
  item: TicketResponse;
}

/** 已交运整退需要先与门店确认交接，再由仓配验收。客服关闭或拒绝时不再引导用户自行寄回。 */
function ReturnProgress({ item }: ReturnProgressProps) {
  if (!item.returnRequested) return null;
  if (!item.inspection) {
    return <Text className="shop-note">{item.status === 'OPEN' ? orderWords.waitingReceipt : orderWords.noReceipt}</Text>;
  }
  return (
    <Text className="shop-note">
      {orderWords.received(item.inspection.received)} · {localTime(item.inspection.createdAt)}
    </Text>
  );
}

/** 按当前可见行再次核对工单正文，声明撤回时只留原单可见的进度。 */
export default function TicketProgress({ order, onRefresh, refreshing }: TicketProgressProps) {
  if (!order.tickets.length) return null;
  const visible = new Set(order.groups.flatMap((group) => group.items.map((line) => line.skuId)));
  return (
    <View>
      <View className="shop-row">
        <Text className="shop-title">{orderWords.status}</Text>
        <ShopButton variant="plain" loading={refreshing} onClick={onRefresh}>{orderWords.queryService}</ShopButton>
      </View>
      {order.tickets.map((item) => (
        <View key={item.id} className="ticket-progress shop-stack">
          <View className="shop-row">
            <Text className="shop-subtitle">{item.returnRequested ? orderWords.returnRequest : orderWords.kinds[item.kind]}</Text>
            <Text className="shop-pill">{orderWords.progress[item.status]}</Text>
          </View>
          <Text className="shop-note">{localTime(item.createdAt)}</Text>
          {visible.has(item.skuId) && item.description ? (
            <View className="ticket-progress__message">
              <Text>{item.description}</Text>
              {item.reply && <Text className="shop-note">{orderWords.reply} · {item.reply}</Text>}
            </View>
          ) : <Text>{orderWords.hiddenTicket}</Text>}
          {item.kind === 'REFUND' && (
            <View className="ticket-progress__refund">
              <ReturnProgress item={item} />
              <Text className="shop-note">{orderWords.funds} · {orderWords.payments[order.paymentStatus]}</Text>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
