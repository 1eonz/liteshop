/** 门店首页。公开商品、条件入口与资质公示来自同一家店的实际能力。 */
import { useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import type { ShopResponse } from '@liteshop/shared-types';
import SearchField from '../../components/SearchField';
import ShopHeader from '../../components/ShopHeader';
import ShopButton from '../../components/ShopButton';
import StoreScreen from '../../features/store/StoreScreen';
import StoreDisclosure from '../../features/store/StoreDisclosure';
import Products from '../../features/catalog/Products';
import ritual from '../../assets/ritual.jpg';
import arrow from '../../assets/icons/arrow.png';
import next from '../../assets/icons/next.png';
import { openCatalog } from '../../navigation';
import { messages } from '../../i18n';
import { catalogWords } from '../../words/catalog';
import ShopEntrance from './components/ShopEntrance';
import PublishedLayout from './components/PublishedLayout';
import { publishedHome } from './layout';
import './index.css';

/** 独立原生文字叠在静物留白区，点击进入本店日用品区。 */
function CareBanner() {
  return (
    <ShopButton variant="plain" className="care-banner" onClick={() => openCatalog('DAILY')}>
      <Image className="care-banner__image" src={ritual} mode="aspectFill" aria-hidden />
      <View className="care-banner__copy">
        <Text className="care-banner__title">{messages.banner}</Text>
        <Text className="care-banner__body">{messages.bannerBody}</Text>
        <View className="care-banner__action">
          <Text>{__PUBLIC_BROWSE_ONLY__ ? catalogWords.publicBrowse : catalogWords.browse}</Text>
          <Image className="shop-chevron" src={arrow} mode="aspectFit" aria-hidden />
        </View>
      </View>
    </ShopButton>
  );
}

/** 页面从当前授权范围获得公开店铺资料。 */
interface HomeContentProps {
  shop: ShopResponse;
}

/** 在权限边界内保留检索词，退出专区或切换门店后组件卸载并清除。 */
function HomeContent({ shop }: HomeContentProps) {
  const [query, setQuery] = useState('');
  const searching = Boolean(query.trim());
  return (
    <View>
      <ShopHeader name={shop.name}>
        <SearchField value={query} placeholder={catalogWords.search} onChange={setQuery} />
      </ShopHeader>
      {!searching && <CareBanner />}
      <StoreDisclosure shop={shop} />
      {!searching && <ShopEntrance shop={shop} />}
      {!searching && (
        <View className="guide-heading">
          <Text className="shop-title">{catalogWords.featured}</Text>
          <ShopButton variant="plain" className="guide-heading__more" onClick={() => openCatalog()}>
            <Text>{catalogWords.all}</Text>
            <Image src={next} className="shop-chevron" mode="aspectFit" aria-hidden />
          </ShopButton>
        </View>
      )}
      <Products tab="home" shop={shop} search={query} onClearSearch={() => setQuery('')} featured={!searching} />
    </View>
  );
}

/** 首页发布与回退仅重建本页检索和轮播。营业状态及买家会话仍由 StoreScreen 管理。 */
export default function StorefrontHome() {
  return <StoreScreen tab="home">{(shop) => {
    const home = publishedHome(shop.home);
    if (!home) return <HomeContent key={shop.code} shop={shop} />;
    return (
      <PublishedLayout key={[shop.code, home.pageId, home.revision].join(':')} shop={shop} blocks={home.components} />
    );
  }}</StoreScreen>;
}
