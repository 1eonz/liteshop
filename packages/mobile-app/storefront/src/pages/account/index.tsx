/** 个人页提供登录、订单、通知和地址管理。换店前注销已有会话，不将账号与选择带到其他门店。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import type { ShopResponse } from '@liteshop/shared-types';
import ShopButton from '../../components/ShopButton';
import StoreScreen from '../../features/store/StoreScreen';
import StoreDisclosure from '../../features/store/StoreDisclosure';
import StoreSwitcher from '../../features/store/StoreSwitcher';
import { LoginPanel } from '../../features/store/Access';
import { openGuide, openScene } from '../../navigation';
import { useDeparture } from '../../features/store/useDeparture';
import { useBuyer } from '../../store/session';
import { messages } from '../../i18n';
import { storeWords } from '../../words/store';
import { notificationWords } from '../../words/notifications';
import ServiceInbox from './components/ServiceInbox';
import MemberPanel from '../../features/membership/MemberPanel';

/** 公众公示与登录能力均取自当前门店。 */
interface BuyerAccountProps {
  shop: ShopResponse;
}

/** 登录后才显示本人订单及收货信息。切店与注销使用同一防重锁。 */
function BuyerAccount({ shop }: BuyerAccountProps) {
  const session = useBuyer((state) => state.session);
  const [showInbox, setShowInbox] = useState(false);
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
        {session && <MemberPanel disabled={busy} />}
        <ShopButton variant="soft" onClick={() => openScene('addresses')}>{messages.addresses}</ShopButton>
        {/* 访客不读取个人记录。收起即卸载查询，重新展开只用服务端本次确认的授权。 */}
        {session && (showInbox ? <ServiceInbox onClose={() => setShowInbox(false)} /> : (
          <ShopButton variant="soft" onClick={() => setShowInbox(true)}>{notificationWords.title}</ShopButton>
        ))}
        <ShopButton variant="plain" onClick={() => openGuide()}>{storeWords.guideHelp}</ShopButton>
      </View>
      <View className="shop-section">
        <Text className="shop-subtitle">{storeWords.shop} · {shop.name}</Text>
        <StoreDisclosure shop={shop} expanded />
        <StoreSwitcher current={shop.code} busy={busy} onConfirm={leaveShop} />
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
