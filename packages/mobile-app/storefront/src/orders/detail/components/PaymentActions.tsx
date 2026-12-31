/** 收银台入口只在后端允许且环境匹配时显示。付款、核实、取消互斥，未决状态不可再次唤起支付。 */
import { useEffect, useRef, useState } from 'react';
import { usePageActive } from '../../../hooks/usePageActive';
import { Text, View } from '@tarojs/components';
import type { LocalPaymentUpdate, OrderResponse, PaymentMode } from '@liteshop/shared-types';
import { useDebounceAction } from '../../../hooks/useDebounceAction';
import { paymentService } from '../../../services/payments';
import { orderService } from '../../../services/orders';
import { useBuyer } from '../../../store/session';
import { payByWeChat, supportsWeChat } from '../../../platform/capabilities';
import { orderWords } from '../../../words/orders';
import { feedback } from '../../../words/feedback';
import { formatPrice } from '../../../utils/display';
import { secondsLeft } from '../../../features/orders/model';
import { Notice } from '../../../components/Feedback';
import ShopButton from '../../../components/ShopButton';
import { runPayment, supportsPayment, type PaymentChoice } from '../paymentFlow';

/** 订单详情持有最新查询结果，子组件只提交已核实的服务端响应。 */
interface PaymentActionsProps {
  order: OrderResponse;
  mode: PaymentMode;
  onResult: (updated: OrderResponse) => void;
}

/** 待核实时最多自动检查三次，保留手动查询。取消定时器不代表撤销交易。 */
const DELAYS_MS = [6000, 12000, 24000];
const outcomes = Object.keys(orderWords.outcomes) as LocalPaymentUpdate['outcome'][];

/** 从原单恢复支付能力。返回前台后仍需查原单，绝不在 Effect 中创建支付尝试。 */
export default function PaymentActions({ order, mode, onResult }: PaymentActionsProps) {
  const [choosing, setChoosing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [priceChanged, setPriceChanged] = useState(false);
  const [remaining, setRemaining] = useState(() => secondsLeft(order, Date.now()));
  const visible = usePageActive();
  const beforeLaunch = useRef(visible);
  const previousTotal = useRef(order.totalCents);
  const [checks, setChecks] = useState(0);
  const scope = useBuyer((state) => state.scope);
  const pay = useDebounceAction((choice: PaymentChoice, id) => runPayment(choice, id, {
    ...paymentService, detail: orderService.detail, local: __LOCAL_SIMULATION__, weapp: supportsWeChat, native: payByWeChat,
    active: () => useBuyer.getState().scope === scope,
    canLaunch: () => beforeLaunch.current,
  }), 800);
  const check = useDebounceAction(paymentService.check, 500);
  const cancel = useDebounceAction(orderService.cancel, 500);
  const busy = pay.busy || check.busy || cancel.busy;
  const unresolved = order.paymentStatus === 'PENDING' || order.paymentStatus === 'REFUNDING' || Boolean(pay.error);
  const allowed = supportsPayment(mode, __LOCAL_SIMULATION__, supportsWeChat);
  const checkRef = useRef<() => void>(() => undefined);
  const canPay = order.canPay && remaining > 0 && !unresolved && allowed;

  /** 再查原订单不会触发支付；手动和自动核实共享同一把锁。 */
  function checkOriginal() {
    if (busy) return;
    setChecks((count) => count + 1);
    void check.run(order.id).then((current) => {
      if (!current) return;
      pay.clearError();
      onResult(current);
    });
  }
  checkRef.current = checkOriginal;

  // 若在查原单期间退出页面，迟到结果不能拉起收银台。平台已经打开后的查证仍遵循原订单身份。
  useEffect(() => {
    beforeLaunch.current = visible;
    return () => { beforeLaunch.current = false; };
  }, [visible]);
  // 定时刷新也可能先于主动操作拿到新金额，此时关闭尚未确认的模拟选项，要求重新核对明细。
  useEffect(() => {
    if (previousTotal.current === order.totalCents) return;
    previousTotal.current = order.totalCents;
    setChoosing(false);
    setPriceChanged(true);
  }, [order.totalCents]);

  useEffect(() => {
    if (!visible || order.status !== 'PENDING_PAYMENT') return;
    const timer = setInterval(() => setRemaining(secondsLeft(order, Date.now())), 1000);
    return () => clearInterval(timer);
  }, [order, visible]);
  useEffect(() => {
    if (!visible || !unresolved || busy || checks >= DELAYS_MS.length) return;
    const timer = setTimeout(() => checkRef.current(), DELAYS_MS[checks]);
    return () => clearTimeout(timer);
  }, [visible, unresolved, busy, checks]);

  /** 模拟结果和小程序原生支付走同一状态机。取消后的继续支付也必须由用户再次点击。 */
  function beginPayment(outcome?: LocalPaymentUpdate['outcome']) {
    if (!canPay || busy) return;
    setChecks(0);
    setCancelled(false);
    setChoosing(false);
    setPriceChanged(false);
    void pay.run({ orderId: order.id, totalCents: order.totalCents, mode, outcome }).then((updated) => {
      if (!updated) return;
      const changed = updated.totalCents !== order.totalCents;
      setPriceChanged(changed);
      setCancelled(!changed && updated.paymentStatus === 'UNPAID' && updated.canPay);
      onResult(updated);
    });
  }

  /** 确认取消只发送到订单服务，不据此推断是否已经扣款。 */
  function cancelOrder() {
    void cancel.run(order.id).then((updated) => {
      if (!updated) return;
      setCancelling(false);
      onResult(updated);
    });
  }

  if (order.status !== 'PENDING_PAYMENT' && !unresolved) return null;
  return (
    <View className="shop-section">
      {order.status === 'PENDING_PAYMENT' && (
        <Text className="shop-note">
          {remaining > 0
            ? orderWords.remaining + ' ' + orderWords.minutes(Math.floor(remaining / 60), remaining % 60)
            : orderWords.timeout}
        </Text>
      )}
      <Notice text={check.error || cancel.error || pay.error} />
      {priceChanged && <Notice text={orderWords.priceChanged + ' ' + formatPrice(order.totalCents)} />}
      {unresolved && (
        <Notice text={order.paymentStatus === 'REFUNDING' ? orderWords.refundUnknown : orderWords.payUnknown} positive />
      )}
      {cancelled && order.canPay && <Notice text={orderWords.payCancelled} positive />}
      {order.canPay && !allowed && <Notice text={orderWords.payUnavailable} />}
      {choosing && canPay && __LOCAL_SIMULATION__ ? (
        <>
          <Text className="shop-subtitle">{orderWords.localTitle} · {formatPrice(order.totalCents)}</Text>
          <Text className="shop-note">{orderWords.localHint}</Text>
          <View className="shop-actions">
            {outcomes.map((outcome) => (
              <ShopButton key={outcome} variant={outcome === 'SUCCESS' ? 'solid' : 'soft'} disabled={busy} onClick={() => beginPayment(outcome)}>
                {orderWords.outcomes[outcome]}
              </ShopButton>
            ))}
            <ShopButton variant="plain" disabled={busy} onClick={() => setChoosing(false)}>{feedback.close}</ShopButton>
          </View>
        </>
      ) : cancelling && order.canCancel ? (
        <>
          <Text className="shop-note">{orderWords.cancelHint}</Text>
          <View className="shop-actions">
            <ShopButton variant="plain" disabled={busy} onClick={() => setCancelling(false)}>{feedback.back}</ShopButton>
            <ShopButton variant="danger" disabled={busy || cancel.cooling} loading={cancel.busy} onClick={cancelOrder}>{orderWords.cancelConfirm}</ShopButton>
          </View>
        </>
      ) : (
        <View className="shop-actions">
          {canPay && (
            <ShopButton disabled={busy || pay.cooling} loading={pay.busy} onClick={() => __LOCAL_SIMULATION__ ? setChoosing(true) : beginPayment()}>
              {cancelled ? orderWords.payAgain : __LOCAL_SIMULATION__ ? orderWords.demoPay : orderWords.pay}
            </ShopButton>
          )}
          <ShopButton variant="soft" disabled={busy || check.cooling} loading={check.busy} onClick={checkOriginal}>{orderWords.check}</ShopButton>
          {order.canCancel && !unresolved && (
            <ShopButton variant="plain" disabled={busy} onClick={() => setCancelling(true)}>{orderWords.cancel}</ShopButton>
          )}
        </View>
      )}
    </View>
  );
}
