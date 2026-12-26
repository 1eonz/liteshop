/** 通过内存中的购买意图进入两步结算。直接刷新或授权改变时没有有效选择，必须重新选购。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import type { Address, QuoteResponse } from '@liteshop/shared-types';
import { blankAddress } from '../../features/address/model';
import StoreScreen from '../../features/store/StoreScreen';
import ShopButton from '../../components/ShopButton';
import { useBuyer } from '../../store/session';
import { checkoutWords } from '../../words/checkout';
import { messages } from '../../i18n';
import { openScene, switchSection } from '../../navigation';
import DeliveryForm from './components/DeliveryForm';
import QuoteReview from './components/QuoteReview';

/** 切回地址编辑时舍弃旧报价和确认，保留当前输入以便修改。 */
function CheckoutSteps() {
  const selection = useBuyer((state) => state.selection);
  const [address, setAddress] = useState<Address>(blankAddress);
  const [quote, setQuote] = useState<QuoteResponse>();

  if (!selection?.items.length) {
    return (
      <View className="shop-empty">
        <Text>{checkoutWords.empty}</Text>
        <ShopButton onClick={() => switchSection('home')}>{messages.continue}</ShopButton>
        <ShopButton variant="plain" onClick={() => openScene('orders')}>{checkoutWords.verify}</ShopButton>
      </View>
    );
  }
  return (
    <>
      <Text className="shop-title">{quote ? checkoutWords.review : messages.checkout}</Text>
      {quote ? (
        <QuoteReview quote={quote} selection={selection} address={address} onChange={() => setQuote(undefined)} />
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
