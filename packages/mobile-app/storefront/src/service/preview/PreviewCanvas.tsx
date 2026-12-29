/** 仅预览静态布局。动态货架和分类用占位说明，不挂载订单、真实商品读取、领券与其他交易入口。 */
import { Text, View } from '@tarojs/components';
import type { StoreBlock, StoreHome } from '@liteshop/shared-types';
import HomeBanner from '../../pages/home/components/HomeBanner';
import { uploadedPicture } from '../../features/catalog/uploadedPicture';
import CatalogImage from '../../features/catalog/CatalogImage';
import { homeWords } from '../../words/home';
import { previewWords as words } from '../../words/preview';
import '../../pages/home/components/published.css';

/** 接收当前轮次仍在有效时间内且已校验的布局，不能从跨页状态恢复。 */
interface PreviewCanvasProps {
  home: StoreHome;
}

/** 广告与每张轮播帧展示静态图，分类和网格展示运营选择的数量，不展示买家权益。 */
export default function PreviewCanvas({ home }: PreviewCanvasProps) {
  /** 仅从预设选择样式与词条，门店文本用原生 Text 输出。 */
  function render(block: StoreBlock) {
    switch (block.type) {
      case 'IMAGE_AD': return <HomeBanner banner={block.banner} active={false} />;
      case 'CAROUSEL': return block.slides.map((slide, index) => <HomeBanner key={index} banner={slide} active={false} />);
      case 'ARTWORK_AD': {
        const src = uploadedPicture(home.artworks?.find((item) => item.imageKey === block.imageKey)?.imageData);
        return src && <CatalogImage className="home-banner__image" src={src} />;
      }
      case 'SEARCH': return <Text className="shop-note">{homeWords.hints[block.hint]}</Text>;
      case 'NOTICE': return <Text>{homeWords.notice} · {block.text}</Text>;
      case 'RICH_TEXT': return (
        <View className={block.align === 'CENTER' ? 'home-copy home-copy--center' : 'home-copy'}>
          <Text className={block.emphasis ? 'home-copy__strong' : ''}>{block.text}</Text>
        </View>
      );
      case 'CATEGORY_NAV': return <Text>{words.categories} · {block.columns}</Text>;
      case 'PRODUCT_GRID':
      case 'PRODUCT_ROW': return (
        <Text>{block.type === 'PRODUCT_GRID' ? words.grid : words.row} · {words.products} × {block.count}</Text>
      );
      case 'COUPONS': return <Text>{homeWords.coupons}</Text>;
      case 'SPACER': return <View aria-hidden className={spaces[block.size]} />;
    }
  }

  return (
    <View className="shop-stack">
      {home.components.map((block) => (
        <View key={block.id} className={block.preset === 'TINT' ? 'home-block home-block--tint' : 'home-block'}>
          {render(block)}
        </View>
      ))}
    </View>
  );
}

// 原始间距仅选择内置尺寸，不将远程数值直接作为样式。
const spaces = { SMALL: 'home-space--small', MEDIUM: 'home-space--medium', LARGE: 'home-space--large' };
