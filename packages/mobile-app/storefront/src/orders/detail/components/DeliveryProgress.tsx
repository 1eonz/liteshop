/** 物流和原生确认收货单独核对。订单已出库不代表平台同步完成，也不能推断已经签收。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import type { OrderResponse } from '@liteshop/shared-types';
import { orderService } from '../../../services/orders';
import { orderWords } from '../../../words/orders';
import { feedback } from '../../../words/feedback';
import { catalogWords } from '../../../words/catalog';
import { StoreError } from '../../../api/protocol';
import { useBuyer } from '../../../store/session';
import { useDebounceAction } from '../../../hooks/useDebounceAction';
import { confirmByWeChat, supportsWeChat } from '../../../platform/capabilities';
import { Notice } from '../../../components/Feedback';
import ShopButton from '../../../components/ShopButton';
import { fulfillmentStep } from '../../../features/orders/model';

/** 订单详情页在收货确认后采用新的服务端快照，失败时可在原页刷新。 */
interface DeliveryProgressProps {
  order: OrderResponse;
  onResult: (updated: OrderResponse) => void;
}

/** 微信仅使用原支付商户单号，不能把前端订单号作为平台订单号。 */
export default function DeliveryProgress({ order, onResult }: DeliveryProgressProps) {
  const [asking, setAsking] = useState(false);
  const { pass, scope } = useBuyer();
  const native = order.receiptMode === 'WECHAT' && !__LOCAL_SIMULATION__ && supportsWeChat
    && Boolean(order.merchantTradeNo && __MERCHANT_ID__);
  const local = order.receiptMode === 'LOCAL' && __LOCAL_SIMULATION__;
  const receipt = useDebounceAction(async (orderId: string, id) => {
    if (!order.canConfirm || (!local && !native)) throw new StoreError(feedback.unavailable);
    if (native && !await confirmByWeChat(order.merchantTradeNo)) {
      throw new StoreError(orderWords.receiptUnknown);
    }
    // 平台组件可能停留很久。期间若已切换身份或退出专区，不得再向新会话发送旧单。
    if (scope !== useBuyer.getState().scope) throw new StoreError(feedback.scopeChanged);
    return orderService.receipt(orderId, id);
  });

  /** 本地需明确确认已收齐，微信由官方组件确认；取消和失败均不改变本地订单状态。 */
  function confirmReceipt() {
    void receipt.run(order.id).then((updated) => {
      if (!updated) return;
      setAsking(false);
      onResult(updated);
    });
  }

  const current = fulfillmentStep(order.status);
  if (current === null && !order.shipments.length && !order.canConfirm) return null;
  return (
    <View className="shop-section shop-stack">
      <View className="shop-row">
        <Text className="shop-subtitle">{orderWords.delivery}</Text>
        {!!order.shipments.length && <Text className="shop-note">{orderWords.shipmentCount(order.shipments.length)}</Text>}
      </View>
      {/* 进度只取原单状态，未登记的物流和预计送达时间不做推断。 */}
      {current !== null && (
        <View className="order-steps">
          {orderWords.steps.map((label, index) => (
            <View key={label} className={index <= current ? 'order-step order-step--done' : 'order-step'}>
              <View className="order-step__dot" aria-hidden>{index < current ? '✓' : index + 1}</View>
              <Text>{label}</Text>
            </View>
          ))}
        </View>
      )}
      {order.shipments.map((shipment) => (
        <View key={shipment.department} className="order-shipment">
          <Text>
            {shipment.department === 'PRIVATE' && !pass ? '' : catalogWords.department[shipment.department] + ' · '}
            {shipment.carrier}
          </Text>
          <Text className="shop-note">{shipment.trackingNo}</Text>
        </View>
      ))}
      {order.shippingSync !== 'NOT_REQUIRED' && (
        <Text className="shop-note">{orderWords.sync} · {orderWords.shipping[order.shippingSync]}</Text>
      )}
      <Notice text={receipt.error} />
      {order.canConfirm && !(native || local) && <Notice text={feedback.unavailable} />}
      {order.canConfirm && (native || local) && (
        <>
          {asking && <Text className="shop-note">{orderWords.receiptQuestion}</Text>}
          <View className="shop-actions">
            {asking && <ShopButton variant="plain" disabled={receipt.busy} onClick={() => setAsking(false)}>{feedback.cancel}</ShopButton>}
            <ShopButton loading={receipt.busy} disabled={receipt.cooling} onClick={() => asking || native ? confirmReceipt() : setAsking(true)}>
              {asking ? orderWords.confirmAgain : orderWords.confirm}
            </ShopButton>
          </View>
        </>
      )}
    </View>
  );
}
