/** 商城页面统一处理店铺公示、页面可见性与权限边界。业务页面通过渲染函数接收本店公开信息。 */
import { useRef, useState, type ReactNode } from 'react';
import { Text, View } from '@tarojs/components';
import { useDidHide, useDidShow } from '@tarojs/taro';
import { useQuery } from '@tanstack/react-query';
import type { ShopResponse } from '@liteshop/shared-types';
import { storeService } from '../../services/store';
import { changePass, expireCredentials, syncRevision, useBuyer } from '../../store/session';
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
import { LoginPanel } from './Access';
import { useDeparture } from './useDeparture';

/** tab 决定使用一级抬头或二级返回入口。需要买家身份的场景在登录前不会挂载真实内容。 */
interface StoreScreenProps {
  tab?: 'home' | 'catalog' | 'cart' | 'account';
  buyerOnly?: boolean;
  children: (shop: ShopResponse) => ReactNode;
}

/** 当前店铺资格按页面恢复和短间隔刷新。身份清除时重置整棵业务子树，包括表单与私密检索词。 */
export default function StoreScreen({ tab, buyerOnly, children }: StoreScreenProps) {
  const [active, setActive] = useState(true);
  const visit = useRef(0);
  const { shop, pass, session, wipe, logoutUnconfirmed } = useBuyer();
  const { busy, leaveShop } = useDeparture();
  const details = useQuery({
    queryKey: ['shop', shop],
    queryFn: ({ signal }) => storeService.load(signal).then((result) => {
      // 新公示进入查询缓存前清空旧权限，不允许业务页先用旧声明渲染一次新门店。
      syncRevision(result.code, result.revision);
      return result;
    }),
    enabled: active,
    // 返回时已主动核对一次门店，短时间内重新启用同一查询无需立即再发第二次。
    staleTime: 1500,
    refetchInterval: active ? 30000 : false,
  });
  const store = details.data;

  useDidHide(() => {
    visit.current += 1;
    setActive(false);
  });
  useDidShow(() => {
    expireCredentials();
    if (!visit.current) return;
    const returning = ++visit.current;
    // 系统页和平台弹窗返回时先核对经营范围，再刷新个人资料。迟到结果不能揭开已隐藏的页面。
    void details.refetch({ cancelRefetch: false }).finally(() => {
      if (returning === visit.current) setActive(true);
    });
  });

  // 隐藏时保留未提交的输入和原生组件回调。到期、退出与切店会立即卸载旧代次，不能在历史页恢复。
  return (
    <View className="shop-page" hidden={!active}>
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
      {details.isPending && <Waiting />}
      {logoutUnconfirmed && <Notice text={storeWords.logoutFailed} />}
      {details.isError && <Notice text={errorText(details.error)} onRetry={() => void details.refetch()} />}
      {details.isError && session && (
        <ShopButton variant="danger" loading={busy} onClick={() => void leaveShop(shop)}>{storeWords.logout}</ShopButton>
      )}
      {store && store.code === shop && (
        <PageActivity.Provider key={wipe} value={active && !details.isError}>
          {/* 网络中断时隐藏旧内容，重试成功可恢复输入。只有身份或版本失效才真正卸载。 */}
          <View hidden={details.isError}>
            {buyerOnly && !session ? <LoginPanel shop={store} /> : children(store)}
          </View>
        </PageActivity.Provider>
      )}
    </View>
  );
}
