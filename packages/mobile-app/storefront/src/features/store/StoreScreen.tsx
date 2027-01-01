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
import { openGuide, returnToStore, switchSection } from '../../navigation';
import { supportsWeChat } from '../../platform/capabilities';
import TabRefresh from '../../platform/TabRefresh';
import { LoginPanel } from './Access';
import StoreDisclosure from './StoreDisclosure';
import StoreSwitcher from './StoreSwitcher';
import { useDeparture } from './useDeparture';
import { useStoreReview } from './useStoreReview';

// 四个 tab 使用各自的页面样式作用域。二级页可按清单场景选择底色，不复用购物车的操作区样式。
const tabStyles = {
  home: 'shop-page shop-page--home',
  catalog: 'shop-page shop-page--catalog',
  cart: 'shop-page shop-page--cart',
  account: 'shop-page shop-page--account',
};

/** tab 决定使用一级抬头或二级返回入口。需要买家身份的场景在登录前不会挂载真实内容。 */
interface StoreScreenProps {
  tab?: 'home' | 'catalog' | 'cart' | 'account';
  /** 二级清单页的底色随页面延伸，短清单和空态也能铺满导航以下的区域。 */
  listBackground?: boolean;
  buyerOnly?: boolean;
  children: (shop: ShopResponse) => ReactNode;
}

/** 只将门店公示和当前登录状态交给内容区，实际会话仍由访问边界管理。 */
interface StoreContentProps extends StoreScreenProps {
  shop: ShopResponse;
  signedIn: boolean;
}

/** 正式 H5 的买家页仅展示本店公开联系方式和可用去向，直链也不挂载登录、地址、结算或查单组件。 */
function StoreContent({ tab, buyerOnly, children, shop, signedIn }: StoreContentProps) {
  if (__PUBLIC_BROWSE_ONLY__ && (buyerOnly || tab === 'account')) {
    return (
      <>
        <View className="guide-intro">
          <Text className="shop-title">{shop.name}</Text>
          <Text className="shop-note">{tab === 'cart' ? storeWords.publicCart : storeWords.publicAccount}</Text>
        </View>
        <StoreDisclosure shop={shop} expanded />
        <View className="shop-actions">
          <ShopButton onClick={() => switchSection('catalog')}>{messages.continue}</ShopButton>
          <ShopButton variant="plain" onClick={() => openGuide()}>{storeWords.guideHelp}</ShopButton>
        </View>
      </>
    );
  }
  if (buyerOnly && !signedIn) return <LoginPanel shop={shop} />;
  return children(shop);
}

/** 隐藏和断网保留输入，撤权会重置整棵业务子树。恢复期允许读取本页数据，抽屉与交易动作继续关闭。 */
export default function StoreScreen(props: StoreScreenProps) {
  const { tab } = props;
  const subpageStyle = props.listBackground ? 'shop-page shop-page--list' : 'shop-page';
  const { shop, pass, session, wipe, logoutUnconfirmed } = useBuyer();
  const { busy, leaveShop } = useDeparture();
  const { visible, readable, revealed, store, error, refresh } = useStoreReview();
  const activity = revealed ? 'active' : readable ? 'reading' : 'hidden';

  // Taro H5 的自定义元素样式可能覆盖 hidden 属性。显式隐藏内容区，确保旧控件不能显示或聚焦。
  return (
    <View className={tab ? tabStyles[tab] : subpageStyle} style={{ display: visible ? '' : 'none' }}>
      {tab && <TabRefresh onRefresh={refresh} />}
      {/* 首页正常展示时由布局放置带搜索的店铺抬头，加载失败仍需保留服务与定位信息。 */}
      {tab && (tab !== 'home' || !revealed) && <ShopHeader title={tab === 'home' ? undefined : messages[tab]} name={store?.name} />}
      {!tab && (
        <View className="shop-row shop-page__navigation">
          {!supportsWeChat && <ShopButton variant="plain" onClick={returnToStore}>{feedback.back}</ShopButton>}
          {__LOCAL_SIMULATION__ && <Text className="shop-note">{messages.local}</Text>}
          <ShopButton variant="plain" onClick={() => switchSection('home')}>{messages.backHome}</ShopButton>
        </View>
      )}
      {!__PUBLIC_BROWSE_ONLY__ && pass && (
        <View className="shop-row">
          <Text className="shop-note">{storeWords.active}</Text>
          <ShopButton variant="plain" onClick={() => changePass()}>{storeWords.leave}</ShopButton>
        </View>
      )}
      {!error && !revealed && <Waiting />}
      {!__PUBLIC_BROWSE_ONLY__ && logoutUnconfirmed && <Notice text={storeWords.logoutFailed} />}
      {/* 固定失败区在 Taro 数据树中的位置。恢复后立即隐藏并卸载操作，避免多个兄弟节点同时移除时残留切店入口。 */}
      <View style={{ display: error ? '' : 'none' }}>
        {error && (
          <>
            <Notice text={errorText(error)} onRetry={() => refresh()} />
            <StoreSwitcher key={wipe} current={shop} busy={busy} onConfirm={leaveShop} />
            {!__PUBLIC_BROWSE_ONLY__ && session && (
              <ShopButton variant="danger" loading={busy} onClick={() => void leaveShop(shop)}>{storeWords.logout}</ShopButton>
            )}
          </>
        )}
      </View>
      {store && (
        <PageActivity.Provider key={wipe} value={activity}>
          <View className="shop-page__content" style={{ display: revealed ? '' : 'none' }}>
            {__PUBLIC_BROWSE_ONLY__ && (tab === 'home' || tab === 'catalog') && (
              <Text className="shop-note">{storeWords.publicNotice}</Text>
            )}
            <StoreContent {...props} shop={store} signedIn={Boolean(session)} />
          </View>
        </PageActivity.Provider>
      )}
    </View>
  );
}
