/** 首页只展示公开的护理与购物指引。检索期间替换首页陈列，清空可还原。 */
import { useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import { GuideLinks, GuideShortcuts } from '../../components/GuideLinks';
import GuideSearch from '../../components/GuideSearch';
import ShopButton from '../../components/ShopButton';
import ShopHeader from '../../components/ShopHeader';
import ritual from '../../assets/ritual.jpg';
import health from '../../assets/health.jpg';
import care from '../../assets/care.jpg';
import arrow from '../../assets/icons/arrow.png';
import next from '../../assets/icons/next.png';
import { openGuide, switchSection } from '../../navigation';
import { messages } from '../../i18n';
import './index.css';

const highlights = [{ topic: 'health', cover: health }, { topic: 'care', cover: care }] as const;

/** 用独立原生文字覆盖留白区域，图中不写死文案，方便文字缩放和读屏。 */
function CareBanner() {
  return (
    <ShopButton variant="plain" className="care-banner" onClick={() => openGuide('care')}>
      <Image className="care-banner__image" src={ritual} mode="aspectFill" aria-hidden />
      <View className="care-banner__copy">
        <Text className="care-banner__title">{messages.banner}</Text>
        <Text className="care-banner__body">{messages.bannerBody}</Text>
        <View className="care-banner__action">
          <Text>{messages.readGuide}</Text>
          <Image className="shop-chevron" src={arrow} mode="aspectFit" aria-hidden />
        </View>
      </View>
    </ShopButton>
  );
}

/** 两个重点主题以静物陈列，禁止用静态价格、库存或虚构商品冒充在售数据。 */
function GuideHighlights() {
  return (
    <View>
      <View className="guide-heading">
        <Text className="shop-title">{messages.guides}</Text>
        <ShopButton variant="plain" className="guide-heading__more" onClick={() => switchSection('catalog')}>
          <Text>{messages.more}</Text>
          <Image src={next} className="shop-chevron" mode="aspectFit" aria-hidden />
        </ShopButton>
      </View>
      <View className="guide-gallery">
        {highlights.map(({ topic, cover }) => (
          <ShopButton key={topic} className="guide-gallery__item" variant="plain" onClick={() => openGuide(topic)}>
            <Image className="guide-gallery__cover" src={cover} mode="aspectFill" aria-hidden />
            <Text className="shop-subtitle">{messages.topics[topic].title}</Text>
            <Text className="shop-note">{messages.topics[topic].subtitle}</Text>
          </ShopButton>
        ))}
      </View>
    </View>
  );
}

/** 输入框保持挂载，用户在结果区和首页间切换时不会丢失输入焦点。 */
export default function StorefrontHome() {
  const [query, setQuery] = useState('');
  return (
    <View className="shop-page">
      <ShopHeader />
      <GuideSearch value={query} onChange={setQuery} />
      {query.trim() ? <GuideLinks query={query} /> : (
        <>
          <CareBanner />
          <GuideShortcuts />
          <GuideHighlights />
        </>
      )}
    </View>
  );
}
