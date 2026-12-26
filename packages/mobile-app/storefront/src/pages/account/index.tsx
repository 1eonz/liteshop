/** 个人页提供登录、订单和地址管理。换店前注销已有会话，不将账号与选择带到其他门店。 */
import { Text, View } from '@tarojs/components';
import type { ShopResponse } from '@liteshop/shared-types';
import ShopButton from '../../components/ShopButton';
import StoreScreen from '../../features/store/StoreScreen';
import StoreDisclosure from '../../features/store/StoreDisclosure';
import { LoginPanel } from '../../features/store/Access';
import { openGuide, openScene } from '../../navigation';
import { useDeparture } from '../../features/store/useDeparture';
import { useBuyer } from '../../store/session';
import { messages } from '../../i18n';
import { storeWords } from '../../words/store';

/** 公众公示与登录能力均取自当前门店。 */
interface BuyerAccountProps {
  shop: ShopResponse;
}

/** 登录后才显示本人订单及收货信息。切店与注销使用同一防重锁。 */
function BuyerAccount({ shop }: BuyerAccountProps) {
  const session = useBuyer((state) => state.session);
  const { busy, leaveShop } = useDeparture();

  return (
    <View>
      {session ? (
        <View className="guide-intro">
          <Text className="shop-title">{shop.name} · {storeWords.signedIn}</Text>
          <Text className="shop-note">{storeWords.accountHelp}</Text>
        </View>
      ) : <LoginPanel shop={shop} />}
      <View className="shop-section shop-stack">
        <ShopButton variant="soft" onClick={() => openScene('orders')}>{messages.orders}</ShopButton>
        <ShopButton variant="soft" onClick={() => openScene('addresses')}>{messages.addresses}</ShopButton>
        <ShopButton variant="plain" onClick={() => openGuide()}>{storeWords.guideHelp}</ShopButton>
      </View>
      <View className="shop-section">
        <Text className="shop-subtitle">{storeWords.shop} · {shop.name}</Text>
        <StoreDisclosure shop={shop} expanded />
        {__LOCAL_SIMULATION__ && (
          <>
            <Text className="shop-note">{storeWords.switchHint}</Text>
            {Object.entries(storeWords.stores).filter(([code]) => code !== shop.code).map(([code, name]) => (
              <ShopButton key={code} variant="plain" disabled={busy} onClick={() => void leaveShop(code)}>
                {storeWords.change} · {name}
              </ShopButton>
            ))}
          </>
        )}
        {session && (
          <ShopButton variant="danger" loading={busy} onClick={() => void leaveShop(shop.code)}>
            {storeWords.logout}
          </ShopButton>
        )}
      </View>
    </View>
  );
}

/** 个人页允许访客进入，登录始终由买家主动触发。 */
export default function StorefrontAccount() {
  return <StoreScreen tab="account">{(shop) => <BuyerAccount shop={shop} />}</StoreScreen>;
}
