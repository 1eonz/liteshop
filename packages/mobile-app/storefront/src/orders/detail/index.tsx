/** 原订单是恢复支付、物流确认与售后的唯一页面，通过登录和访问范围复核后才查看明细。 */
import { useEffect, useState } from 'react';
import { useRouter } from '@tarojs/taro';
import { Text, View } from '@tarojs/components';
import { useQuery } from '@tanstack/react-query';
import type { OrderResponse, ShopResponse } from '@liteshop/shared-types';
import { changePass, useBuyer } from '../../store/session';
import { usePageReadable } from '../../hooks/usePageActive';
import { queryClient } from '../../api/query';
import { errorText } from '../../api/protocol';
import { orderService } from '../../services/orders';
import { orderWords } from '../../words/orders';
import { storeWords } from '../../words/store';
import { feedback } from '../../words/feedback';
import { openScene } from '../../navigation';
import { formatPrice, localTime } from '../../utils/display';
import { hasHiddenGroup } from '../../features/orders/model';
// 与确认页保持相同的公共样式引入顺序，避免小程序提取分包共用样式时产生顺序冲突。
import StoreScreen from '../../features/store/StoreScreen';
import StoreDisclosure from '../../features/store/StoreDisclosure';
import OrderGroups from '../../features/orders/OrderGroups';
import { AgePanel } from '../../features/store/Access';
import { Notice, Waiting } from '../../components/Feedback';
import ShopButton from '../../components/ShopButton';
import PaymentActions from './components/PaymentActions';
import DeliveryProgress from './components/DeliveryProgress';
import OrderSupport from './components/OrderSupport';
import SalesVoucher from './components/SalesVoucher';
import './index.css';

/** 业务引用仅用于请求，页面不得从 URL 接受金额、付款人、商户号或状态。 */
interface OrderDetailProps {
  id: string;
  shop: ShopResponse;
}

/** 按原订单拉取资金、发货与服务进度，无法查证时保留重新查询入口。 */
function BuyerOrder({ id, shop }: OrderDetailProps) {
  const { scope, pass } = useBuyer();
  const active = usePageReadable();
  const [showGate, setShowGate] = useState(false);
  const key = ['buyer', scope, 'order', id];
  const result = useQuery({
    queryKey: key, queryFn: ({ signal }) => orderService.detail(id, signal), enabled: active && Boolean(id),
  });
  const hidden = result.isSuccess && hasHiddenGroup(result.data);
  useEffect(() => {
    // 已带声明查本人原单仍返回隐藏分组，表示本次声明不再有效。同步清理栈内旧选择和服务草稿。
    // 只采用当前可见页完成的结果，避免历史页在新声明确认后用旧摘要再次撤销新声明。
    if (active && hidden && pass && !result.isFetching && scope === useBuyer.getState().scope) changePass();
  }, [active, hidden, pass, result.isFetching, scope]);

  /** 接受已授权的本单响应，取消更早发出的旧查询，避免支付完成后又变回待付款。 */
  function update(order: OrderResponse) {
    if (order.id !== id || scope !== useBuyer.getState().scope) return;
    void queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData(key, order);
    void queryClient.invalidateQueries({ queryKey: ['buyer', scope, 'orders'] });
  }

  /** 顶部刷新、断线重试和工单查进度只需一份原单响应。切店或隐藏后不再发起读取。 */
  function reload() {
    if (!id || !active || result.isFetching || scope !== useBuyer.getState().scope) return;
    void result.refetch({ cancelRefetch: false });
  }

  if (!id) return <Notice text={orderWords.missing} />;
  if (result.isPending) return <Waiting />;
  if (result.isError) return <Notice text={errorText(result.error)} onRetry={reload} retrying={result.isFetching} />;
  const order = result.data;
  return (
    <View>
      <View className="order-overview-heading">
        <View className="shop-row order-overview-heading__state">
          <Text className="shop-title">{orderWords.statuses[order.status]}</Text>
          <Text className="shop-pill">{orderWords.payments[order.paymentStatus]}</Text>
          <ShopButton variant="plain" loading={result.isFetching} onClick={reload}>{feedback.refresh}</ShopButton>
        </View>
        <Text className="shop-note">{orderWords.number} {order.orderNo}</Text>
        <Text className="shop-note">{orderWords.created} {localTime(order.createdAt)}</Text>
        <Text className="shop-note">{orderWords.receiver} · {order.receiverSummary}</Text>
        <View className="shop-row order-overview-heading__amount">
          <Text className="shop-subtitle">{orderWords.total}</Text>
          <Text className="shop-price">{formatPrice(order.totalCents)}</Text>
        </View>
        {/* 仅使用已核实累计额。旧接口缺字段时仅在整单全退后沿用原总额。 */}
        {order.paymentStatus === 'REFUNDED' && (
          <Text className="shop-note">{orderWords.amountReturned} {formatPrice(order.refundedCents ?? order.totalCents)}</Text>
        )}
        {order.paymentStatus !== 'REFUNDED' && order.refundedCents !== undefined && order.refundedCents > 0 && (
          <Text className="shop-note">{orderWords.refunded} {formatPrice(order.refundedCents)}</Text>
        )}
        <Notice text={order.holdReason} />
      </View>
      <PaymentActions order={order} mode={shop.paymentMode} onResult={update} />
      <DeliveryProgress order={order} onResult={update} />
      {hidden && (
        <View className="shop-section">
          <Text className="shop-note">{storeWords.historyHidden}</Text>
          {showGate ? <AgePanel history onDismiss={() => setShowGate(false)} /> : (
            <ShopButton variant="plain" onClick={() => setShowGate(true)}>{orderWords.history}</ShopButton>
          )}
        </View>
      )}
      <OrderGroups groups={order.groups} totals={order} />
      <SalesVoucher order={order} />
      {/* 原单进入新状态、上笔退款到账或有行隐藏时，丢弃先前的规格、数量、留言和交接确认。 */}
      <OrderSupport
        key={[order.id, order.status, order.paymentStatus, order.refundedCents, hidden].join(':')}
        order={order}
        onRefresh={reload}
        refreshing={result.isFetching}
      />
      <StoreDisclosure shop={shop} expanded />
      <ShopButton variant="plain" onClick={() => openScene('orders', undefined, true)}>{orderWords.orderList}</ShopButton>
    </View>
  );
}

/** 深链与首次提交进入同一受保护页面，不依赖上一页是否仍在栈中。 */
export default function OrderDetailPage() {
  const { params } = useRouter();
  return <StoreScreen buyerOnly>{(shop) => <BuyerOrder id={params.id ?? ''} shop={shop} />}</StoreScreen>;
}
