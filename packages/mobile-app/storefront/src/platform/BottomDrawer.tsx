/** 微信用原生 PageContainer 接住系统返回和遮罩点击，正文控件与业务行为由调用方提供。 */
import { createContext, useContext, useLayoutEffect, useState, type PropsWithChildren, type ReactNode } from 'react';
import { PageContainer, PageMeta, ScrollView, Text, View } from '@tarojs/components';
import ShopButton from '../components/ShopButton';
import { feedback } from '../words/feedback';
import './drawer.css';

// 微信每页只允许一个 PageContainer。锁只属于这一页，上一页的弹层不能影响下一页的滚动。
const PageScrollLock = createContext<(locked: boolean) => void>(() => undefined);

/** Taro 会将 PageMeta 提升至独立数据域，卸载节点不会清掉上一次 pageStyle，须显式写回空串。 */
export function DrawerPage({ children }: PropsWithChildren) {
  const [locked, setLocked] = useState(false);
  return (
    <PageScrollLock.Provider value={setLocked}>
      <PageMeta pageStyle={locked ? 'overflow: hidden;' : ''} />
      {children}
    </PageScrollLock.Provider>
  );
}

/** 是否挂载由详情页控制。关闭只表达离开意图，scrollTo 指向需要主动展示的内部提示。 */
export interface BottomDrawerProps {
  title: string;
  onClose: () => void;
  scrollTo?: string;
  children: ReactNode;
}

/** 微信模板将 PageMeta 提升到首节点。保留原页面滚动位置，抽屉外的动作只能关闭，不能提交。 */
export default function BottomDrawer({ title, onClose, scrollTo, children }: BottomDrawerProps) {
  const lock = useContext(PageScrollLock);
  useLayoutEffect(() => {
    lock(true);
    // 遮罩、系统返回、撤权和门店加载失败都会结束弹层，均须释放页面滚动。
    return () => lock(false);
  }, [lock]);
  return (
    <PageContainer
      position="bottom"
      show
      overlay
      closeOnSlideDown
      duration={0}
      customStyle="background: transparent;"
      onBeforeLeave={onClose}
      onClickOverlay={onClose}
    >
      <View className="bottom-drawer" aria-label={title}>
        <View className="bottom-drawer__header">
          <Text className="shop-title">{title}</Text>
          <ShopButton variant="plain" onClick={onClose}>{feedback.close}</ShopButton>
        </View>
        {/* 部分微信基础库的纵向滚动要求显式高度。横屏还要预留标题和系统返回操作空间。 */}
        <ScrollView
          className="bottom-drawer__scroll"
          style={{ height: '60vh', maxHeight: 'calc(100vh - var(--spacing-24))' }}
          scrollY
          scrollIntoView={scrollTo}
          enhanced
        >
          <View className="bottom-drawer__body">{children}</View>
        </ScrollView>
      </View>
    </PageContainer>
  );
}
