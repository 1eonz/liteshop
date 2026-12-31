/** 微信的原生 tabBar 不占业务视口。操作栏固定到可用区域底部，滚动正文按栏高占位。 */
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { View } from '@tarojs/components';
import { createSelectorQuery, nextTick, useResize } from '@tarojs/taro';

/** 一级页传 tab，由宿主保留手势安全区。二级页面自行包含该区域。 */
export interface ActionDockProps {
  tab?: boolean;
  children: ReactNode;
}

/** 错误、长金额、横竖屏切换都会改变底栏高度。测量结果只写回当前已挂载的这一轮。 */
export default function ActionDock({ children, tab }: ActionDockProps) {
  const [height, setHeight] = useState<number>();
  const [resize, setResize] = useState(0);
  useResize(() => setResize((revision) => revision + 1));

  useLayoutEffect(() => {
    let active = true;
    // 微信异步将本次 React 内容同步到视图层，提前查询会拿到上一次提示的高度。
    nextTick(() => {
      if (!active) return;
      createSelectorQuery().select('.shop-bar').boundingClientRect((result) => {
        const rect = Array.isArray(result) ? result[0] : result;
        if (active && rect?.height) setHeight(Math.ceil(rect.height));
      }).exec();
    });
    return () => { active = false; };
  }, [children, resize]);

  return (
    <View style={{ height: height ? height + 'px' : 'var(--spacing-24)' }}>
      <View className={tab ? 'shop-bar' : 'shop-bar shop-bar--safe'}>{children}</View>
    </View>
  );
}
