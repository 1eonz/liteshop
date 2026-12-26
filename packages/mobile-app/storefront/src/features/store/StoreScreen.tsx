/** 商城页面统一处理店铺公示、页面可见性与权限边界。业务页面通过渲染函数接收本店公开信息。 */
import type { ReactNode } from 'react';
import { Text, View } from '@tarojs/components';
import type { ShopResponse } from '@liteshop/shared-types';
import { changePass, useBuyer } from '../../store/session';
import { errorText } from '../../api/protocol';
import { PageActivity } from '../../hooks/usePageActive';
import { storeWords } from '../../words/store';
import { messages } from '../../i18n';
import { feedback } from '../../words/feedback';
import { Notice, Waiting } from '../../components/Feedback';
import ShopButton from '../../components/ShopButton';
import ShopHeader from '../../components/ShopHeader';
import { returnToStore, switchSection } from '../../navigation';
import { supportsWeChat } from '../../platform/capabilities';
import TabRefresh from '../../platform/TabRefresh';
import { LoginPanel } from './Access';
import { useDeparture } from './useDeparture';
import { useStoreReview } from './useStoreReview';

/** tab 决定使用一级抬头或二级返回入口。需要买家身份的场景在登录前不会挂载真实内容。 */
interface StoreScreenProps {
  tab?: 'home' | 'catalog' | 'cart' | 'account';
  buyerOnly?: boolean;
  children: (shop: ShopResponse) => ReactNode;
}

/** 隐藏和断网保留输入，撤权会重置整棵业务子树。恢复期允许读取本页数据，抽屉与交易动作继续关闭。 */
export default function StoreScreen({ tab, buyerOnly, children }: StoreScreenProps) {
  const { shop, pass, session, wipe, logoutUnconfirmed } = useBuyer();
  const { busy, leaveShop } = useDeparture();
  const { visible, readable, revealed, store, error, refresh } = useStoreReview();
  const activity = revealed ? 'active' : readable ? 'reading' : 'hidden';

  // Taro H5 的自定义元素样式可能覆盖 hidden 属性。显式隐藏内容区，确保旧控件不能显示或聚焦。
  return (
    <View className="shop-page" style={{ display: visible ? '' : 'none' }}>
      {tab && <TabRefresh onRefresh={refresh} />}
      {tab ? <ShopHeader title={tab === 'home' ? undefined : messages[tab]} name={store?.name} /> : (
        <View className="shop-row">
          {!supportsWeChat && <ShopButton variant="plain" onClick={returnToStore}>{feedback.back}</ShopButton>}
          {__LOCAL_SIMULATION__ && <Text className="shop-note">{messages.local}</Text>}
          <ShopButton variant="plain" onClick={() => switchSection('home')}>{messages.backHome}</ShopButton>
        </View>
      )}
      {pass && (
        <View className="shop-row">
          <Text className="shop-note">{storeWords.active}</Text>
          <ShopButton variant="plain" onClick={() => changePass()}>{storeWords.leave}</ShopButton>
        </View>
      )}
      {!error && !revealed && <Waiting />}
      {logoutUnconfirmed && <Notice text={storeWords.logoutFailed} />}
      {error && <Notice text={errorText(error)} onRetry={() => refresh()} />}
      {error && session && (
        <ShopButton variant="danger" loading={busy} onClick={() => void leaveShop(shop)}>{storeWords.logout}</ShopButton>
      )}
      {store && (
        <PageActivity.Provider key={wipe} value={activity}>
          <View style={{ display: revealed ? '' : 'none' }}>
            {buyerOnly && !session ? <LoginPanel shop={store} /> : children(store)}
          </View>
        </PageActivity.Provider>
      )}
    </View>
  );
}
