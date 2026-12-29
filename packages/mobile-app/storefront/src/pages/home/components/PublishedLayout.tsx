/** 已发布首页。固定公示与准入独立，布局只调整内容顺序、分类位置和有限展示选项。 */
import { useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import type { ShopResponse, StoreBlock, StoreHome } from '@liteshop/shared-types';
import SearchField from '../../../components/SearchField';
import ShopHeader from '../../../components/ShopHeader';
import ShopButton from '../../../components/ShopButton';
import StoreDisclosure from '../../../features/store/StoreDisclosure';
import Products from '../../../features/catalog/Products';
import { openCatalog, switchSection } from '../../../navigation';
import { uploadedPicture } from '../../../features/catalog/uploadedPicture';
import { catalogWords } from '../../../words/catalog';
import { homeWords } from '../../../words/home';
import next from '../../../assets/icons/next.png';
import ShopEntrance from './ShopEntrance';
import HomeCarousel from './HomeCarousel';
import HomeBanner from './HomeBanner';
import './published.css';

/** 商品区只选择范围和数量，商品资格与实时价格仍由原商品列表核实。 */
interface HomeGridProps {
  shop: ShopResponse;
  block: Extract<StoreBlock, { type: 'PRODUCT_GRID' | 'PRODUCT_ROW' }>;
}

/** 日用品入口同时约束列表和跳转。精选沿用本店当前可访问的完整商品范围。 */
function HomeGrid({ shop, block }: HomeGridProps) {
  const department = block.source === 'DAILY' ? 'DAILY' : undefined;
  return (
    <>
      <View className="guide-heading">
        <Text className="shop-title">{department ? catalogWords.department.DAILY : catalogWords.featured}</Text>
        <ShopButton variant="plain" className="guide-heading__more" onClick={() => openCatalog(department)}>
          <Text>{department ? homeWords.more : catalogWords.all}</Text>
          <Image src={next} className="shop-chevron" mode="aspectFit" aria-hidden />
        </ShopButton>
      </View>
      <Products tab="home" shop={shop} department={department} grid={block} search="" />
    </>
  );
}

/** 组件按本页唯一编号复用，只有新发布、换店或授权撤回才整体重建。 */
interface PublishedLayoutProps {
  shop: ShopResponse;
  home: StoreHome;
}

/** 搜索时仅保留原位置的输入控件，卸载轮播和各商品网格，避免额外请求或光标丢失。 */
export default function PublishedLayout({ shop, home }: PublishedLayoutProps) {
  const [query, setQuery] = useState('');
  const blocks = home.components;
  const searching = Boolean(query.trim());
  // 仅首个搜索块并入抬头。后置搜索保留运营指定顺序，检索时仍复用同一个输入节点。
  const first = blocks[0];
  const headerSearch = first.type === 'SEARCH';
  const start = headerSearch ? 1 : 0;
  const lead = blocks[start];
  const hasBanner = lead?.type === 'CAROUSEL' || lead?.type === 'IMAGE_AD' || lead?.type === 'ARTWORK_AD';
  const hasNavigation = blocks.some((block) => block.type === 'CATEGORY_NAV');

  /** 封闭联合仅映射到随包组件，间距和底色都使用本地预设。 */
  function renderBlock(block: StoreBlock) {
    switch (block.type) {
      case 'SEARCH':
        return <SearchField value={query} placeholder={homeWords.hints[block.hint]} onChange={setQuery} />;
      case 'CAROUSEL':
        return <HomeCarousel block={block} />;
      case 'IMAGE_AD':
        return <HomeBanner banner={block.banner} />;
      case 'ARTWORK_AD': {
        const item = home.artworks?.find((art) => art.imageKey === block.imageKey);
        const src = uploadedPicture(item?.imageData);
        return src && <HomeBanner banner={block} picture={src} />;
      }
      case 'CATEGORY_NAV':
        return <ShopEntrance shop={shop} columns={block.columns} />;
      case 'PRODUCT_ROW':
      case 'PRODUCT_GRID':
        return <HomeGrid shop={shop} block={block} />;
      case 'NOTICE':
        return (
          <View className="home-copy">
            <Text className="home-copy__title">{homeWords.notice}</Text>
            <Text>{block.text}</Text>
          </View>
        );
      case 'RICH_TEXT':
        // 只以纯文本节点输出。拒绝运行标记、远程跳转、内联样式或任意富文本节点。
        return (
          <View className={block.align === 'CENTER' ? 'home-copy home-copy--center' : 'home-copy'}>
            <Text className={block.emphasis ? 'home-copy__strong' : ''}>{block.text}</Text>
          </View>
        );
      case 'COUPONS':
        return (
          <ShopButton variant="plain" className="home-coupons" onClick={() => switchSection('account')}>
            <Text className="shop-subtitle">{homeWords.coupons}</Text>
            <Text className="shop-note">{homeWords.benefitEntry}</Text>
            <Image src={next} className="shop-chevron" mode="aspectFit" aria-hidden />
          </ShopButton>
        );
      case 'SPACER':
        return <View aria-hidden className={spaceClass[block.size]} />;
    }
  }

  /** 公示固定在首图之后、任何商品之前。检索时卸载其他区块，避免重复请求。 */
  function renderSection(block: StoreBlock) {
    if (searching && block.type !== 'SEARCH') return null;
    if (__PUBLIC_BROWSE_ONLY__ && block.type === 'COUPONS') return null;
    const style = block.preset === 'TINT' ? 'home-block home-block--tint' : 'home-block';
    return <View key={block.id} className={style}>{renderBlock(block)}</View>;
  }

  return (
    <View>
      <ShopHeader name={shop.name}>{headerSearch && renderSection(first)}</ShopHeader>
      {hasBanner && renderSection(lead)}
      <StoreDisclosure shop={shop} />
      {!searching && !hasNavigation && <ShopEntrance shop={shop} />}
      {blocks.slice(start + Number(hasBanner)).map(renderSection)}
      {searching && <Products tab="home" shop={shop} search={query} onClearSearch={() => setQuery('')} />}
    </View>
  );
}

// 与运营台预览保持相同的三档留白，禁止把配置值直接注入样式。
const spaceClass = { SMALL: 'home-space--small', MEDIUM: 'home-space--medium', LARGE: 'home-space--large' };
