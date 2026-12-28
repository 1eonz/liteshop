/** 当前页持有轮播位置，滑动交给各端视窗。离开首页不再自动换帧。 */
import { useEffect, useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import SlideViewport from '../../../platform/SlideViewport';
import type { StoreBlock } from '@liteshop/shared-types';
import ShopButton from '../../../components/ShopButton';
import { usePageActive } from '../../../hooks/usePageActive';
import next from '../../../assets/icons/next.png';
import { homeWords } from '../../../words/home';
import { adjacentSlide } from '../layout';
import HomeBanner from './HomeBanner';

/** 每个轮播独立读取发布时的图片顺序和毫秒间隔，重新发布后由外层重置。 */
interface HomeCarouselProps {
  block: Extract<StoreBlock, { type: 'CAROUSEL' }>;
}

/** 只有可见且已通过营业复核的页面继续轮换。手切后等待买家主动恢复，避免覆盖手动选择。 */
export default function HomeCarousel({ block }: HomeCarouselProps) {
  const { slides, intervalMs } = block;
  const active = usePageActive();
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(true);

  /** 上一张和下一张都可首尾循环，不用依赖不同平台复制的循环节点。 */
  function move(step: 1 | -1) {
    setPlaying(false);
    setPosition((index) => adjacentSlide(index, slides.length, step));
  }

  useEffect(() => {
    if (!active || !playing) return;
    const timer = setInterval(() => {
      setPosition((index) => adjacentSlide(index, slides.length, 1));
    }, intervalMs);
    return () => clearInterval(timer);
  }, [active, playing, intervalMs, slides.length]);

  return (
    <View className="home-carousel">
      <SlideViewport current={position} onSwipe={(index) => {
        setPlaying(false);
        setPosition(index);
      }}>
        {slides.map((banner, index) => (
          <HomeBanner key={index} banner={banner} active={index === position} />
        ))}
      </SlideViewport>
      <View className="home-carousel__controls">
        <View className="home-carousel__dots" aria-hidden>
          {slides.map((_, index) => (
            <View key={index} className={index === position ? 'home-carousel__dot home-carousel__dot--current' : 'home-carousel__dot'} />
          ))}
        </View>
        <ShopButton variant="plain" label={homeWords.previous} onClick={() => move(-1)}>
          <Image className="shop-chevron home-carousel__back" src={next} mode="aspectFit" aria-hidden />
        </ShopButton>
        <Text>{position + 1} / {slides.length}</Text>
        <ShopButton variant="plain" className="home-carousel__toggle" onClick={() => setPlaying(!playing)}>
          {playing ? homeWords.pause : homeWords.play}
        </ShopButton>
        <ShopButton variant="plain" label={homeWords.next} onClick={() => move(1)}>
          <Image className="shop-chevron" src={next} mode="aspectFit" aria-hidden />
        </ShopButton>
      </View>
    </View>
  );
}
