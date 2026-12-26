/** 通过内存中的购买意图进入两步结算。直接刷新或授权改变时没有有效选择，必须重新选购。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import type { Address, QuoteResponse } from '@liteshop/shared-types';
import { blankAddress } from '../../features/address/model';
import StoreScreen from '../../features/store/StoreScreen';
import ShopButton from '../../components/ShopButton';
import { Notice } from '../../components/Feedback';
import { useBuyer } from '../../store/session';
import { checkoutWords } from '../../words/checkout';
import { messages } from '../../i18n';
import { openScene, returnToStore, switchSection } from '../../navigation';
import DeliveryForm from './components/DeliveryForm';
import QuoteReview from './components/QuoteReview';

/** 切回地址编辑时舍弃旧报价和确认，保留当前输入以便修改。 */
function CheckoutSteps() {
  const selection = useBuyer((state) => state.selection);
  const [address, setAddress] = useState<Address>(blankAddress);
  const [quote, setQuote] = useState<QuoteResponse>();
  const [withdrawn, setWithdrawn] = useState(false);

  /** 商品失效时立即移除报价和同意项。保留手填地址，重新核算仍须买家主动提交。 */
  function withdrawQuote() {
    setQuote(undefined);
    setWithdrawn(true);
  }

  if (!selection?.items.length) {
    return (
      <View className="shop-empty">
        <Text>{checkoutWords.empty}</Text>
        <ShopButton onClick={() => switchSection('home')}>{messages.continue}</ShopButton>
        <ShopButton variant="plain" onClick={() => openScene('orders')}>{checkoutWords.verify}</ShopButton>
      </View>
    );
  }
  if (withdrawn) {
    // 原报价失效后先让买家决定去向。重进地址页才加载地址簿，重新试算还需确认本次收货资料。
    return (
      <View className="shop-section">
        <Notice text={checkoutWords.stale} />
        <View className="shop-actions">
          <ShopButton variant="plain" onClick={returnToStore}>{messages.continue}</ShopButton>
          <ShopButton onClick={() => setWithdrawn(false)}>{checkoutWords.quoteAgain}</ShopButton>
        </View>
      </View>
    );
  }
  return (
    <>
      <Text className="shop-title">{quote ? checkoutWords.review : messages.checkout}</Text>
      {quote ? (
        <QuoteReview
          quote={quote}
          selection={selection}
          address={address}
          onChange={() => setQuote(undefined)}
          onWithdraw={withdrawQuote}
        />
      ) : (
        <DeliveryForm value={address} selection={selection} onChange={setAddress} onReady={setQuote} />
      )}
    </>
  );
}

/** 已登录且拥有有效购买意图的买家才能进入试算。 */
export default function CheckoutPage() {
  return <StoreScreen buyerOnly>{() => <CheckoutSteps />}</StoreScreen>;
}
