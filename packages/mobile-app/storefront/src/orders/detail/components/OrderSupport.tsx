/** 按订单行受理售后与质量反馈。整单退款单独告知金额，服务回复和资金状态分开显示。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import FieldControl from '../../../platform/FieldControl';
import type { OrderResponse, TicketCreate, TicketKind } from '@liteshop/shared-types';
import { orderService } from '../../../services/orders';
import { permitsRefund, permitsReturn } from '../../../features/orders/model';
import { orderWords } from '../../../words/orders';
import { feedback } from '../../../words/feedback';
import { formatPrice } from '../../../utils/display';
import { useDebounceAction } from '../../../hooks/useDebounceAction';
import { Choice, Notice } from '../../../components/Feedback';
import ShopButton from '../../../components/ShopButton';
import TicketProgress from './TicketProgress';

/** 申请完成后原订单重新查询，避免把受理误显示成处理完成。 */
interface OrderSupportProps {
  order: OrderResponse;
  onRefresh: () => void;
  refreshing: boolean;
}

/** 留言只保存在当前受控页面，退出专区和切店时跟随访问边界销毁。 */
export default function OrderSupport({ order, onRefresh, refreshing }: OrderSupportProps) {
  const [kind, setKind] = useState<TicketKind>();
  const [skuId, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const ticket = useDebounceAction((input: TicketCreate, id) => orderService.ticket(order.id, input, id));
  const items = order.groups.flatMap((group) => group.items);
  const kinds: TicketKind[] = ['SERVICE', 'QUALITY'];
  const canReturn = permitsReturn(order);
  const returning = kind === 'REFUND' && canReturn;
  if (permitsRefund(order) || canReturn) kinds.push('REFUND');
  const canApply = order.canRequestService && items.length > 0;

  /** 每次主动开始新申请均重置上一次的内容，不把质量反馈误提交为退款。 */
  function resetTicket(next?: TicketKind) {
    setKind(next);
    setSku(items[0]?.skuId ?? '');
    setDescription('');
    setSubmitted(false);
    setInvalid(false);
    setConfirmed(false);
    ticket.clearError();
  }

  /** 选择必须属于当前可见订单行；服务端仍会复核本人、商品和申请条件。 */
  function handleSubmit() {
    if (!kind || !kinds.includes(kind) || !items.some((line) => line.skuId === skuId) || (returning && !confirmed)) return;
    if (!description.trim()) {
      setInvalid(true);
      return;
    }
    // 只在明确选择并确认已交运整退时携带新字段，旧的未发货退款和质量反馈维持原请求。
    void ticket.run({ kind, skuId, description: description.trim(), ...(returning && { returnRequested: true }) }).then((result) => {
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
              <Text className="shop-subtitle">{returning ? orderWords.returnRequest : orderWords.kinds[kind]}</Text>
              {kind === 'REFUND' && (
                <>
                  <Text>{orderWords.refundTotal} {formatPrice(order.totalCents)}</Text>
                  <Notice text={returning ? orderWords.returnHint : orderWords.refundHint} />
                </>
              )}
              <Text>{returning ? orderWords.returnLine : orderWords.line}</Text>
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
              {returning && (
                <Choice checked={confirmed} onChange={setConfirmed} disabled={ticket.busy}>
                  {orderWords.returnConsent(order.itemCount)}
                </Choice>
              )}
              <Notice text={invalid ? orderWords.textRequired : ticket.error} />
              <View className="shop-actions">
                <ShopButton variant="plain" disabled={ticket.busy} onClick={() => resetTicket()}>{feedback.cancel}</ShopButton>
                <ShopButton loading={ticket.busy} disabled={returning && !confirmed} onClick={handleSubmit}>
                  {returning ? orderWords.confirmReturn : orderWords.request}
                </ShopButton>
              </View>
            </View>
          ) : (
            <View className="shop-actions">
              {kinds.map((item) => (
                <ShopButton key={item} variant="soft" disabled={ticket.busy || refreshing} onClick={() => resetTicket(item)}>
                  {item === 'REFUND' && canReturn ? orderWords.returnRequest : orderWords.kinds[item]}
                </ShopButton>
              ))}
            </View>
          )}
          {submitted && <Notice text={orderWords.submittedTicket} positive />}
        </View>
      )}
      <TicketProgress order={order} onRefresh={onRefresh} refreshing={refreshing} />
    </View>
  );
}
