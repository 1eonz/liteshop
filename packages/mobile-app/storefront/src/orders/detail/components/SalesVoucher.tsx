/** 原单明细中按需读取销售凭证。隐藏页面和收起凭证时卸载查询，返回后重新校验本店及声明。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import { useQuery } from '@tanstack/react-query';
import type { OrderResponse } from '@liteshop/shared-types';
import { errorText } from '../../../api/protocol';
import { Notice, Waiting } from '../../../components/Feedback';
import ShopButton from '../../../components/ShopButton';
import { canReadVoucher } from '../../../features/orders/model';
import { usePageActive } from '../../../hooks/usePageActive';
import { orderService } from '../../../services/orders';
import { useBuyer } from '../../../store/session';
import { formatPrice, localTime } from '../../../utils/display';
import { orderWords } from '../../../words/orders';
import { voucherWords as words } from '../../../words/voucher';

/** 只接收当前原单，凭证的门店名称、批号和批准资料均来自独立核验的成交快照。 */
interface SalesVoucherProps {
  order: OrderResponse;
}

/** 出库状态和累计退款变化时重读凭证，避免继续展示原先的批次或金额。 */
function VoucherDetails({ order }: SalesVoucherProps) {
  const scope = useBuyer((state) => state.scope);
  const query = useQuery({
    queryKey: ['buyer', scope, 'voucher', order.id, order.status, order.refundedCents],
    queryFn: ({ signal }) => orderService.voucher(order.id, order.orderNo, signal),
  });
  if (query.isPending) return <Waiting />;
  if (query.isError)
    return <Notice text={errorText(query.error)} onRetry={() => void query.refetch()} />;
  const voucher = query.data;
  const missingLots = order.status === 'PAID' ? words.beforeDispatch : words.missing;
  return (
    <View className="shop-stack">
      <Text className="shop-subtitle">{words.title}</Text>
      <Text className="shop-note">{words.note}</Text>
      <View>
        <Text className="shop-subtitle">
          {words.shop} · {voucher.shopName || words.missing}
        </Text>
        <Text className="shop-note">
          {orderWords.number} {voucher.orderNo}
        </Text>
        <Text className="shop-note">
          {words.paidAt} {localTime(voucher.paidAt)}
        </Text>
      </View>
      <View className="shop-row">
        <Text>
          {words.paid} {formatPrice(voucher.paidCents)}
        </Text>
        <Text>
          {orderWords.refunded} {formatPrice(voucher.refundedCents)}
        </Text>
      </View>
      {voucher.lines.map((line, index) => (
        <View key={index}>
          <Text className="shop-subtitle">
            {line.title} · {line.label}
          </Text>
          <Text>
            {formatPrice(line.unitCents)} × {line.quantity}
          </Text>
          <Text className="shop-note">
            {words.lots} · {line.lots.join('、') || missingLots}
          </Text>
          <Text className="shop-note">
            {words.manufacturer} · {line.manufacturer || words.missing}
          </Text>
          <Text className="shop-note">
            {words.approval} · {line.approvalNo || words.missing}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** 原单有隐藏行时统一通过原页声明入口恢复，不展示残缺凭证。 */
export default function SalesVoucher({ order }: SalesVoucherProps) {
  const [expanded, setExpanded] = useState(false);
  const active = usePageActive();
  if (!canReadVoucher(order)) return null;
  return (
    <View className="shop-section shop-stack">
      <ShopButton variant="soft" onClick={() => setExpanded(!expanded)}>
        {expanded ? words.hide : words.show}
      </ShopButton>
      {active && expanded && <VoucherDetails order={order} />}
    </View>
  );
}
