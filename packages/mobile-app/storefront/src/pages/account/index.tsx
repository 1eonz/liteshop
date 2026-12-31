/** 个人页提供登录、订单、通知和地址管理。换店前注销已有会话，不将账号与选择带到其他门店。 */
import { useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import type { ShopResponse } from '@liteshop/shared-types';
import address from '../../assets/icons/address.png';
import alerts from '../../assets/icons/alerts.png';
import brand from '../../assets/icons/brand.png';
import help from '../../assets/icons/help.png';
import orders from '../../assets/icons/orders.png';
import ShopButton from '../../components/ShopButton';
import StoreLink from '../../features/store/StoreLink';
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
import './index.css';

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
    <View className="account">
      {session ? (
        <View className="account__identity">
          <Image src={brand} className="account__logo" mode="aspectFit" aria-hidden />
          <View className="shop-grow">
            <Text className="shop-title">{shop.name} · {storeWords.signedIn}</Text>
            <Text className="shop-note">{storeWords.accountHelp}</Text>
          </View>
        </View>
      ) : <LoginPanel shop={shop} />}
      <View className="account__menu">
        <StoreLink icon={orders} title={messages.orders} onClick={() => openScene('orders')} />
        {session && <MemberPanel disabled={busy} />}
        <StoreLink icon={address} title={messages.addresses} onClick={() => openScene('addresses')} />
        {/* 访客不读取个人记录。收起即卸载查询，重新展开只用服务端本次确认的授权。 */}
        {session && (showInbox ? <ServiceInbox onClose={() => setShowInbox(false)} /> : (
          <StoreLink icon={alerts} title={notificationWords.title} onClick={() => setShowInbox(true)} />
        ))}
        <StoreLink icon={help} title={storeWords.guideHelp} onClick={() => openGuide()} />
      </View>
      <View className="account__store">
        <Text className="shop-subtitle">{storeWords.shop} · {shop.name}</Text>
        <StoreDisclosure shop={shop} expanded />
      </View>
      <StoreSwitcher current={shop.code} busy={busy} onConfirm={leaveShop} />
      {session && (
        <ShopButton variant="plain" className="account__logout" loading={busy} onClick={() => void leaveShop(shop.code)}>
          {storeWords.logout}
        </ShopButton>
      )}
    </View>
  );
}

/** 个人页允许访客进入，登录始终由买家主动触发。 */
export default function StorefrontAccount() {
  return <StoreScreen tab="account">{(shop) => <BuyerAccount shop={shop} />}</StoreScreen>;
}
