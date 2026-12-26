/** 按订单行受理售后与质量反馈。整单退款单独告知金额，服务回复和资金状态分开显示。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import FieldControl from '../../../platform/FieldControl';
import type { OrderResponse, TicketCreate, TicketKind } from '@liteshop/shared-types';
import { orderService } from '../../../services/orders';
import { permitsRefund } from '../../../features/orders/model';
import { orderWords } from '../../../words/orders';
import { feedback } from '../../../words/feedback';
import { formatPrice, localTime } from '../../../utils/display';
import { useDebounceAction } from '../../../hooks/useDebounceAction';
import { Notice } from '../../../components/Feedback';
import ShopButton from '../../../components/ShopButton';

/** 申请完成后原订单重新查询，避免把受理误显示成处理完成。 */
interface OrderSupportProps {
  order: OrderResponse;
  onRefresh: () => void;
}

/** 留言只保存在当前受控页面，退出专区和切店时跟随访问边界销毁。 */
export default function OrderSupport({ order, onRefresh }: OrderSupportProps) {
  const [kind, setKind] = useState<TicketKind>();
  const [skuId, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const ticket = useDebounceAction((input: TicketCreate, id) => orderService.ticket(order.id, input, id));
  const items = order.groups.flatMap((group) => group.items);
  const kinds: TicketKind[] = ['SERVICE', 'QUALITY'];
  if (permitsRefund(order)) kinds.push('REFUND');
  const canApply = order.canRequestService && items.length > 0;

  /** 每次主动开始新申请均重置上一次的内容，不把质量反馈误提交为退款。 */
  function resetTicket(next?: TicketKind) {
    setKind(next);
    setSku(items[0]?.skuId ?? '');
    setDescription('');
    setSubmitted(false);
    setInvalid(false);
    ticket.clearError();
  }

  /** 选择必须属于当前可见订单行；服务端仍会复核本人、商品和申请条件。 */
  function handleSubmit() {
    if (!kind || !kinds.includes(kind) || !items.some((line) => line.skuId === skuId)) return;
    if (!description.trim()) {
      setInvalid(true);
      return;
    }
    void ticket.run({ kind, skuId, description: description.trim() }).then((result) => {
      if (!result) return;
      resetTicket();
      setSubmitted(true);
      onRefresh();
    });
  }

  return (
    <View>
      {canApply && (
        <View className="shop-section">
          <Text className="shop-subtitle">{orderWords.service}</Text>
          <Text className="shop-note">{orderWords.complaint}</Text>
          {kind && kinds.includes(kind) ? (
            <View className="shop-stack">
              <Text className="shop-subtitle">{orderWords.kinds[kind]}</Text>
              {kind === 'REFUND' && (
                <>
                  <Text>{orderWords.refundTotal} {formatPrice(order.totalCents)}</Text>
                  <Notice text={orderWords.refundHint} />
                </>
              )}
              <Text>{orderWords.line}</Text>
              {items.map((line) => (
                <ShopButton
                  key={line.skuId}
                  disabled={ticket.busy}
                  variant={skuId === line.skuId ? 'solid' : 'soft'}
                  onClick={() => setSku(line.skuId)}
                >
                  {line.title} · {line.skuLabel}
                </ShopButton>
              ))}
              <Text>{orderWords.issue}</Text>
              <FieldControl
                kind="message"
                className="order-support__message"
                label={orderWords.issue}
                placeholder={orderWords.helpHint}
                limit={500}
                value={description}
                disabled={ticket.busy}
                onChange={(next) => {
                  setInvalid(false);
                  setDescription(next);
                }}
              />
              <Notice text={invalid ? orderWords.textRequired : ticket.error} />
              <View className="shop-actions">
                <ShopButton variant="plain" disabled={ticket.busy} onClick={() => resetTicket()}>{feedback.cancel}</ShopButton>
                <ShopButton loading={ticket.busy} onClick={handleSubmit}>{orderWords.request}</ShopButton>
              </View>
            </View>
          ) : (
            <View className="shop-actions">
              {kinds.map((item) => (
                <ShopButton key={item} variant="soft" onClick={() => resetTicket(item)}>{orderWords.kinds[item]}</ShopButton>
              ))}
            </View>
          )}
          {submitted && <Notice text={orderWords.submittedTicket} positive />}
        </View>
      )}
      {!!order.tickets.length && <Text className="shop-title">{orderWords.status}</Text>}
      {order.tickets.map((item) => (
        <View key={item.id} className="shop-section">
          <View className="shop-row">
            <Text className="shop-subtitle">{orderWords.kinds[item.kind]}</Text>
            <Text className="shop-pill">{orderWords.progress[item.status]}</Text>
          </View>
          <Text className="shop-note">{localTime(item.createdAt)}</Text>
          <Text>{item.description || orderWords.hiddenTicket}</Text>
          {item.reply && <Text className="shop-note">{orderWords.reply} · {item.reply}</Text>}
          {item.kind === 'REFUND' && <Text className="shop-note">{orderWords.payments[order.paymentStatus]}</Text>}
        </View>
      ))}
    </View>
  );
}
