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
import { memberWords } from '../../words/membership';
import { messages } from '../../i18n';
import { openScene, returnToStore, switchSection } from '../../navigation';
import DeliveryForm from './components/DeliveryForm';
import QuoteReview from './components/QuoteReview';
import './index.css';

/** 切回地址编辑时舍弃旧报价和确认，保留当前输入以便修改。 */
function CheckoutSteps() {
  const selection = useBuyer((state) => state.selection);
  const [address, setAddress] = useState<Address>(blankAddress);
  const [quote, setQuote] = useState<QuoteResponse>();
  const [campaignId, setCampaignId] = useState<string>();
  const [withdrawn, setWithdrawn] = useState(false);

  /** 商品失效时立即移除报价和同意项。保留手填地址，重新核算仍须买家主动提交。 */
  function withdrawQuote() {
    setQuote(undefined);
    setCampaignId(undefined);
    setWithdrawn(true);
  }

  /** 优惠选择变化必须立即卸载旧确认页。只保留手填地址，重新提交核算后才有新报价。 */
  function chooseCampaign(id?: string) {
    setQuote(undefined);
    setCampaignId(id);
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
          campaignId={campaignId}
          onPick={chooseCampaign}
          onChange={() => setQuote(undefined)}
          onWithdraw={withdrawQuote}
        />
      ) : (
        <>
          {campaignId && (
            <View className="shop-row">
              <Text className="shop-note">{memberWords.recalculate}</Text>
              <ShopButton variant="plain" onClick={() => chooseCampaign()}>{memberWords.remove}</ShopButton>
            </View>
          )}
          <DeliveryForm key={campaignId ?? 'none'} value={address} selection={selection} campaignId={campaignId}
            onChange={setAddress} onReady={setQuote} />
        </>
      )}
    </>
  );
}

/** 已登录且拥有有效购买意图的买家才能进入试算。 */
export default function CheckoutPage() {
  return <StoreScreen buyerOnly>{() => <CheckoutSteps />}</StoreScreen>;
}
