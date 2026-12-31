/** 微信的原生 tabBar 不占业务视口。操作栏固定到可用区域底部，滚动正文按栏高占位。 */
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { View } from '@tarojs/components';
import { nextTick, useDidHide, useDidShow, useResize } from '@tarojs/taro';
import type Taro from '@tarojs/taro';

// Taro 会给尚未实现的 API 生成同名包装函数。必须确认宿主实际提供此能力才可调用。
declare const wx: Partial<Pick<typeof Taro, 'createSelectorQuery'>>;

/** 一级页传 tab，由宿主保留手势安全区。二级页面自行包含该区域。 */
export interface ActionDockProps {
  tab?: boolean;
  children: ReactNode;
}

/** 错误、长金额、横竖屏切换都会改变底栏高度。测量结果只写回当前已挂载的这一轮。 */
export default function ActionDock({ children, tab }: ActionDockProps) {
  const [height, setHeight] = useState<number>();
  const [resize, setResize] = useState(0);
  const [visible, setVisible] = useState(true);
  useDidHide(() => setVisible(false));
  useDidShow(() => setVisible(true));
  useResize(() => setResize((revision) => revision + 1));

  useLayoutEffect(() => {
    // 旧宿主缺少节点查询时保留默认占位，交易操作仍可正常显示和提交。
    if (!visible || typeof wx === 'undefined' || typeof wx.createSelectorQuery !== 'function') return;
    let active = true;
    // 微信异步将本次 React 内容同步到视图层，提前查询会拿到上一次提示的高度。
    nextTick(() => {
      if (!active) return;
      wx.createSelectorQuery?.().select('.shop-bar').boundingClientRect((result) => {
        const rect = Array.isArray(result) ? result[0] : result;
        if (!active || !rect || !Number.isFinite(rect.height) || rect.height <= 0) return;
        // 只在实际高度变化时更新占位。测量完成引起的局部渲染不重新查询视图层。
        setHeight(Math.ceil(rect.height));
      }).exec();
    });
    return () => { active = false; };
  }, [children, resize, visible]);

  return (
    <View style={{ height: height ? height + 'px' : 'var(--spacing-24)' }}>
      <View className={tab ? 'shop-bar' : 'shop-bar shop-bar--safe'}>{children}</View>
    </View>
  );
}
