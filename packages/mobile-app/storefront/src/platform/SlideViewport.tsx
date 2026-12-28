/** 微信原生滑动视窗，负责把用户手势交还给受控轮播。不在这里自行开启自动播放。 */
import type { ReactNode } from 'react';
import { Swiper, SwiperItem } from '@tarojs/components';

/** current 为从零开始的可见帧下标。内容顺序由外层的发布快照固定，onSwipe 只响应主动滑动。 */
export interface SlideViewportProps {
  current: number;
  children: ReactNode[];
  onSwipe: (index: number) => void;
}

/** 点击按钮与计时器触发的程序换帧不反向覆盖手动位置。 */
export default function SlideViewport({ current, children, onSwipe }: SlideViewportProps) {
  return (
    <Swiper className="home-carousel__slides" current={current} onChange={({ detail }) => {
      if (detail.source === 'touch' && Number.isInteger(detail.current) && children[detail.current]) onSwipe(detail.current);
    }}>
      {children.map((child, index) => <SwiperItem key={index}>{child}</SwiperItem>)}
    </Swiper>
  );
}
