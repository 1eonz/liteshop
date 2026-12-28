/** 买家原单的售后记录。分别展示客服答复、仓配实收和资金进度，只有渠道确认后才能标记已退款。 */
import { Text, View } from '@tarojs/components';
import type { OrderResponse, TicketResponse } from '@liteshop/shared-types';
import ShopButton from '../../../components/ShopButton';
import { ticketFunds } from '../../../features/orders/model';
import { orderWords } from '../../../words/orders';
import { formatPrice, localTime } from '../../../utils/display';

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

/** 交运后的退回需要先与门店确认交接，再由仓配验收。客服关闭或拒绝时不再引导用户自行寄回。 */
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

/** 新旧整退工单的申请数量可能为零或缺失，只有正数表示单规格按件退回。 */
function ticketTitle(item: TicketResponse) {
  if (item.returnRequested && item.returnQuantity) return orderWords.requestedUnits(item.returnQuantity);
  return item.returnRequested ? orderWords.returnRequest : orderWords.kinds[item.kind];
}

/** 按当前可见行再次核对工单正文，声明撤回时只留原单可见的进度。 */
export default function TicketProgress({ order, onRefresh, refreshing }: TicketProgressProps) {
  if (!order.tickets.length) return null;
  const visible = new Map(order.groups.flatMap((group) => group.items.map((line) => [line.skuId, line] as const)));
  return (
    <View>
      <View className="shop-row">
        <Text className="shop-title">{orderWords.status}</Text>
        <ShopButton variant="plain" loading={refreshing} onClick={onRefresh}>{orderWords.queryService}</ShopButton>
      </View>
      {/* 原单有多次退款时仅在列表上方显示一次整单状态，防止把后续退款中写到已结工单。 */}
      {order.tickets.some((item) => item.kind === 'REFUND') && (
        <Text className="shop-note">{orderWords.funds} · {orderWords.payments[order.paymentStatus]}</Text>
      )}
      {order.tickets.map((item) => (
        <View key={item.id} className="ticket-progress shop-stack">
          <View className="shop-row">
            <Text className="shop-subtitle">{ticketTitle(item)}</Text>
            <Text className="shop-pill">{orderWords.progress[item.status]}</Text>
          </View>
          <Text className="shop-note">{localTime(item.createdAt)}</Text>
          {visible.has(item.skuId) && item.description ? (
            <View className="ticket-progress__message">
              {Boolean(item.returnQuantity) && (
                <Text className="shop-subtitle">{visible.get(item.skuId)?.title} · {visible.get(item.skuId)?.skuLabel}</Text>
              )}
              <Text>{item.description}</Text>
              {item.reply && <Text className="shop-note">{orderWords.reply} · {item.reply}</Text>}
            </View>
          ) : <Text>{orderWords.hiddenTicket}</Text>}
          {item.kind === 'REFUND' && (
            <View className="ticket-progress__refund">
              <ReturnProgress item={item} />
              <Text className="shop-note">{orderWords.refundResult[ticketFunds(item)]}</Text>
              {item.refundCents !== undefined && item.refundCents > 0 && (
                <Text className="shop-note">
                  {item.refundVerified ? orderWords.verifiedAmount : orderWords.thisRefund} {formatPrice(item.refundCents)}
                </Text>
              )}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
