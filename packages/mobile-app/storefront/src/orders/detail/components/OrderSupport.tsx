/** 按订单行受理售后与质量反馈。整退明确涉及全部包裹，按件退回只展示和确认本次规格数量。 */
import { Text, View } from '@tarojs/components';
import type { OrderResponse } from '@liteshop/shared-types';
import FieldControl from '../../../platform/FieldControl';
import { permitsReturn, unitsRemaining, type SupportChoice } from '../../../features/orders/model';
import { orderWords } from '../../../words/orders';
import { feedback } from '../../../words/feedback';
import { formatPrice } from '../../../utils/display';
import { Choice, Notice } from '../../../components/Feedback';
import QuantityInput from '../../../components/QuantityInput';
import ShopButton from '../../../components/ShopButton';
import { useSupportForm } from '../useSupportForm';
import TicketProgress from './TicketProgress';

/** 申请完成后原订单重新查询，避免把受理误显示成处理完成。 */
interface OrderSupportProps {
  order: OrderResponse;
  onRefresh: () => void;
  refreshing: boolean;
}

/** 留言只保存在当前受控页面，退出专区和切店时跟随访问边界销毁。 */
export default function OrderSupport({ order, onRefresh, refreshing }: OrderSupportProps) {
  const form = useSupportForm(order, refreshing, onRefresh);
  const { choice, choices, partial, returning, line, busy } = form;
  const wholeReturn = returning && !partial;
  const confirmLabel = partial ? orderWords.confirmUnits : orderWords.confirmReturn;

  /** 已发货的整单退款必须明确实物退回，不能沿用未发货的仅退款文案。 */
  function choiceLabel(option: SupportChoice) {
    if (option === 'RETURN_UNITS') return orderWords.unitRequest;
    if (option === 'REFUND' && permitsReturn(order)) return orderWords.returnRequest;
    return orderWords.kinds[option];
  }

  return (
    <View>
      {choices.length > 0 && (
        <View className="shop-section">
          <Text className="shop-subtitle">{orderWords.service}</Text>
          <Text className="shop-note">{orderWords.complaint}</Text>
          {choice && choices.includes(choice) ? (
            <View className="shop-stack">
              <Text className="shop-subtitle">{choiceLabel(choice)}</Text>
              {choice === 'REFUND' && (
                <>
                  <Text>{orderWords.refundTotal} {formatPrice(order.totalCents)}</Text>
                  <Notice text={returning ? orderWords.returnHint : orderWords.refundHint} />
                </>
              )}
              {partial && <Text className="shop-note">{orderWords.unitHint}</Text>}
              <Text>{wholeReturn ? orderWords.returnLine : orderWords.line}</Text>
              {form.items.map((item) => (
                <ShopButton
                  key={item.skuId}
                  disabled={busy || (partial && unitsRemaining(item) < 1)}
                  variant={line?.skuId === item.skuId ? 'solid' : 'soft'}
                  pressed={line?.skuId === item.skuId}
                  onClick={() => form.selectLine(item.skuId)}
                >
                  {item.title} · {item.skuLabel}
                  {partial && orderWords.remainingUnits(unitsRemaining(item))}
                </ShopButton>
              ))}
              {partial && (
                <View className="shop-row">
                  <Text>{orderWords.quantity}</Text>
                  <QuantityInput value={form.quantity} max={form.remaining} disabled={busy} onChange={form.changeQuantity} />
                </View>
              )}
              <Text>{orderWords.issue}</Text>
              <FieldControl
                kind="message"
                className="order-support__message"
                label={orderWords.issue}
                placeholder={orderWords.helpHint}
                limit={500}
                value={form.description}
                disabled={busy}
                onChange={form.describe}
              />
              {returning && line && (
                <Choice checked={form.confirmed} onChange={form.setConfirmed} disabled={busy}>
                  {partial ? orderWords.unitConsent(line.title, line.skuLabel, form.quantity) : orderWords.returnConsent(order.itemCount)}
                </Choice>
              )}
              <Notice text={form.error} />
              <View className="shop-actions">
                <ShopButton variant="plain" disabled={busy} onClick={() => form.start()}>{feedback.cancel}</ShopButton>
                <ShopButton loading={busy} disabled={form.blocked} onClick={form.submit}>
                  {returning ? confirmLabel : orderWords.request}
                </ShopButton>
              </View>
            </View>
          ) : (
            <View className="shop-actions">
              {choices.map((item) => (
                <ShopButton key={item} variant="soft" disabled={busy || refreshing} onClick={() => form.start(item)}>
                  {choiceLabel(item)}
                </ShopButton>
              ))}
            </View>
          )}
          {form.submitted && <Notice text={orderWords.submittedTicket} positive />}
        </View>
      )}
      <TicketProgress order={order} onRefresh={onRefresh} refreshing={refreshing} />
    </View>
  );
}
