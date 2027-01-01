/** 买家订单列表不显示商品名、图片、地址或服务正文。切换状态重新从第一页查询。 */
import { useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import next from '../../assets/icons/next.png';
import { useQuery } from '@tanstack/react-query';
import type { OrderStatus, OrderSummary } from '@liteshop/shared-types';
import StoreScreen from '../../features/store/StoreScreen';
import ShopButton from '../../components/ShopButton';
import EmptyState from '../../components/EmptyState';
import { orderListRecovery } from '../../features/orders/model';
import { Notice, Waiting } from '../../components/Feedback';
import Pagination from '../../components/Pagination';
import { useBuyer } from '../../store/session';
import { usePageReadable } from '../../hooks/usePageActive';
import { errorText } from '../../api/protocol';
import { orderService } from '../../services/orders';
import { orderWords } from '../../words/orders';
import { messages } from '../../i18n';
import { feedback } from '../../words/feedback';
import { formatPrice, localTime } from '../../utils/display';
import { openScene, switchSection } from '../../navigation';
import './index.css';

const states = Object.keys(orderWords.statuses) as OrderStatus[];

/** 列表仅拿到订单摘要，不能从商品缓存拼接私密名称、规格、图片或地址。 */
interface OrderOverviewProps {
  summary: OrderSummary;
}

/** 待付显示实际截止时间，其他状态保留下单时间。全部操作都回到原单再次核对资格。 */
function OrderOverview({ summary }: OrderOverviewProps) {
  const pending = summary.status === 'PENDING_PAYMENT';
  return (
    <View className="order-overview shop-stack">
      <View>
        <View className="shop-row">
          <Text className="order-overview__label">{orderWords.number}</Text>
          <Text className="shop-pill">{orderWords.statuses[summary.status]}</Text>
        </View>
        {/* 将单号放在独立的原生文本中，长按选择时不夹带状态和标签，不在源串中插入断行符。 */}
        <Text className="order-overview__number" userSelect>{summary.orderNo}</Text>
      </View>
      <View className="shop-row order-overview__status">
        <Text>{orderWords.payments[summary.paymentStatus]}</Text>
        <Text>{pending ? orderWords.deadline : orderWords.created} {localTime(pending ? summary.expiresAt : summary.createdAt)}</Text>
      </View>
      {/* 部分退款仍为已支付，额外显示服务端已核实累计额，不能据此推断订单已全退。 */}
      {summary.refundedCents !== undefined && summary.refundedCents > 0 && (
        <Text className="shop-note">{orderWords.refunded} {formatPrice(summary.refundedCents)}</Text>
      )}
      {/* 汇总金额与查看入口放在同一行。此处仅跳转，避免把查看误认为直接付款操作。 */}
      <View className="shop-row">
        <View className="order-overview__amount">
          <Text className="shop-note">{feedback.count(summary.itemCount)}</Text>
          <Text className="shop-price">{formatPrice(summary.totalCents)}</Text>
        </View>
        <ShopButton className="order-overview__detail" variant="plain" onClick={() => openScene('order', summary.id)}>
          <Text>{orderWords.detail}</Text>
          <Image className="shop-chevron" src={next} mode="aspectFit" aria-hidden />
        </ShopButton>
      </View>
    </View>
  );
}

/** 页码、筛选和刷新由列表持有，返回时统一页面边界刷新本次会话查询。 */
function BuyerOrders() {
  const scope = useBuyer((state) => state.scope);
  const active = usePageReadable();
  const [status, setStatus] = useState<OrderStatus>();
  const [page, setPage] = useState(1);
  const result = useQuery({
    queryKey: ['buyer', scope, 'orders', status, page],
    enabled: active,
    queryFn: ({ signal }) => orderService.list({ status, page, size: 12 }, signal),
  });
  const recovery = result.isSuccess && !result.data.list.length ? orderListRecovery(page, status) : undefined;
  const actions = { first: orderWords.firstPage, all: orderWords.showAll, home: messages.continue };

  /** 刷新与错误重试共享正在执行的读取，避免在退出或切店后唤醒旧订单。 */
  function reload() {
    if (!active || result.isFetching || useBuyer.getState().scope !== scope) return;
    void result.refetch({ cancelRefetch: false });
  }

  /** 当前筛选仍可能有其他页订单。只在买家主动请求查看全部时移除筛选。 */
  function recover() {
    if (!active || !recovery || useBuyer.getState().scope !== scope) return;
    if (recovery.action === 'home') {
      switchSection('home');
      return;
    }
    if (recovery.action === 'all') setStatus(undefined);
    setPage(1);
  }

  return (
    <View className="orders-list">
      <View className="shop-row">
        <Text className="shop-title">{messages.orders}</Text>
        <ShopButton variant="plain" loading={result.isFetching} onClick={reload}>{feedback.refresh}</ShopButton>
      </View>
      <View className="order-filters">
        {[undefined, ...states].map((item) => (
          <ShopButton
            key={item ?? 'all'}
            variant={status === item ? 'solid' : 'plain'}
            pressed={status === item}
            className="order-filters__item"
            onClick={() => {
              setStatus(item);
              setPage(1);
            }}
          >
            {item ? orderWords.statuses[item] : feedback.all}
          </ShopButton>
        ))}
      </View>
      {result.isPending && <Waiting />}
      {result.isError && <Notice text={errorText(result.error)} onRetry={reload} retrying={result.isFetching} />}
      {recovery && (
        <EmptyState
          title={orderWords.empty}
          description={recovery.description}
          actionLabel={actions[recovery.action]}
          onAction={recover}
        />
      )}
      {result.isSuccess && result.data.list.map((summary) => <OrderOverview key={summary.id} summary={summary} />)}
      {result.isSuccess && !recovery && (
        <Pagination page={page} size={result.data.size} total={result.data.total} onChange={setPage} />
      )}
    </View>
  );
}

/** 未登录的直达入口只允许本人登录，不能利用订单号查看其他店铺。 */
export default function OrdersListPage() {
  return <StoreScreen buyerOnly listBackground>{() => <BuyerOrders />}</StoreScreen>;
}
