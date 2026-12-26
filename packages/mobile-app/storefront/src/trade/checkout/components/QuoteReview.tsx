/** 确认环节持有报价、独立条款和一次提交。网络结果未知时冻结原意图，避免更换参数产生重复订单。 */
import { useEffect, useState } from 'react';
import { Text, View } from '@tarojs/components';
import type { Address, OrderCreate, QuoteResponse } from '@liteshop/shared-types';
import { ActionBar, Choice, Notice } from '../../../components/Feedback';
import ShopButton from '../../../components/ShopButton';
import OrderGroups from '../../../features/orders/OrderGroups';
import { addressSummary } from '../../../features/address/model';
import { useDebounceAction } from '../../../hooks/useDebounceAction';
import { checkoutService } from '../../../services/checkout';
import { checkoutWords } from '../../../words/checkout';
import { addressWords } from '../../../words/address';
import { formatPrice, localTime } from '../../../utils/display';
import { openScene } from '../../../navigation';
import { useBuyer, type Selection } from '../../../store/session';
import { queryClient } from '../../../api/query';
import { StoreError } from '../../../api/protocol';
import { prepareOrder, hasConsents } from '../model';

/** 费用与资格变动只能回到报价阶段再次确认。 */
interface QuoteReviewProps {
  quote: QuoteResponse;
  address: Address;
  selection: Selection;
  onChange: () => void;
}

/** 原报价即将失效时按绝对到期时间阻止新下单；网络重试仍可用同一标识查回原订单。 */
export default function QuoteReview({ quote, address, selection, onChange }: QuoteReviewProps) {
  const [privateConsent, setPrivate] = useState(false);
  const [otcConsent, setOtc] = useState(false);
  const [expired, setExpired] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const submit = useDebounceAction((input: OrderCreate, id) => checkoutService.submit(input, id).catch((error) => {
    // 网关异常或断线不能推断事务失败。原单允许重放，明确的 4xx 则回到调整步骤。
    setUnknown(!(error instanceof StoreError && error.status >= 400 && error.status < 500));
    throw error;
  }), 800);
  const consents = { privateConsent, otcConsent };
  const allowed = hasConsents(quote, consents);
  const locked = submit.busy || unknown;

  useEffect(() => {
    const timer = setTimeout(() => setExpired(true), Math.max(0, Date.parse(quote.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [quote.expiresAt]);

  /** 一旦拿到订单就移除已消费的选择，使用替换导航进入原单，不能把浏览器返回当作二次下单入口。 */
  function placeOrder() {
    if (!allowed) return;
    if (!unknown && Date.parse(quote.expiresAt) <= Date.now()) {
      setExpired(true);
      return;
    }
    void submit.run(prepareOrder(selection, quote, address, consents)).then((order) => {
      if (!order) return;
      useBuyer.setState({ selection: undefined });
      // 跳转前只标记原购物车和列表已过期。页面重新可见时再读取库存与订单，避免刷新隐藏页。
      void queryClient.invalidateQueries({ queryKey: ['buyer', useBuyer.getState().scope], refetchType: 'none' });
      void openScene('order', order.id, true);
    });
  }

  return (
    <View>
      <View className="shop-section">
        <Text className="shop-subtitle">{addressWords.current}</Text>
        <Text className="shop-note">{addressSummary(address)}</Text>
        <ShopButton variant="plain" disabled={locked} onClick={onChange}>{checkoutWords.changeAddress}</ShopButton>
        <Text className="shop-note">{checkoutWords.quoteUntil} {localTime(quote.expiresAt)}</Text>
      </View>
      <OrderGroups groups={quote.groups} totals={quote} />
      {quote.requiresPrivateConsent && (
        <Choice checked={privateConsent} onChange={setPrivate} disabled={locked}>{checkoutWords.privateConsent}</Choice>
      )}
      {quote.requiresOtcConsent && (
        <Choice checked={otcConsent} onChange={setOtc} disabled={locked}>{checkoutWords.otcConsent}</Choice>
      )}
      {!allowed && <Text className="shop-note">{checkoutWords.consentHint}</Text>}
      <Notice text={unknown ? checkoutWords.unknown : submit.error} />
      {unknown && (
        <ShopButton variant="plain" onClick={() => openScene('orders')}>{checkoutWords.verify}</ShopButton>
      )}
      {!unknown && (expired || submit.error) && (
        <>
          <Notice text={expired ? checkoutWords.quoteExpired : checkoutWords.stale} />
          <ShopButton variant="soft" onClick={onChange}>{checkoutWords.quoteAgain}</ShopButton>
        </>
      )}
      <ActionBar>
        <Text className="shop-price">{checkoutWords.due} {formatPrice(quote.totalCents)}</Text>
        <ShopButton disabled={!allowed || (!unknown && (expired || Boolean(submit.error)))} loading={submit.busy} onClick={placeOrder}>
          {unknown ? checkoutWords.retry : checkoutWords.submit}
        </ShopButton>
      </ActionBar>
    </View>
  );
}
