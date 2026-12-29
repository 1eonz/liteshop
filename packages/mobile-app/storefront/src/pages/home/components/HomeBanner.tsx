/** 轮播与广告共用的中性素材。跳转从站内导航选择，不执行布局提供的网址或其他参数。 */
import { Image, Text, View } from '@tarojs/components';
import type { StoreBanner } from '@liteshop/shared-types';
import ShopButton from '../../../components/ShopButton';
import CatalogImage from '../../../features/catalog/CatalogImage';
import { openCatalog, openGuide } from '../../../navigation';
import { homeWords } from '../../../words/home';
import ritual from '../../../assets/ritual.jpg';
import care from '../../../assets/care.jpg';
import health from '../../../assets/health.jpg';
import arrow from '../../../assets/icons/arrow.png';

const pictures = { RITUAL: ritual, CARE: care, HEALTH: health };

/** 非当前轮播帧只显示静物图，不创建可聚焦的隐藏跳转按钮。 */
type HomeBannerProps =
  | { banner: StoreBanner; active?: boolean; picture?: never }
  | { banner: Pick<StoreBanner, 'target'>; active?: never; picture: string };

/** 宽幅静物图的左侧有独立留白，其他图片统一用下方图注，保证文字与背景有足够对比度。 */
export default function HomeBanner({ banner, active = true, picture: uploaded }: HomeBannerProps) {
  const { target } = banner;
  const art = 'art' in banner ? banner.art : undefined;
  // 上传图只能来自已复核的本次发布快照。保留完整图面与图注，解码失败时使用目录统一占位。
  const picture = art
    ? <Image className="home-banner__image" src={pictures[art]} mode="aspectFill" aria-hidden />
    : <CatalogImage className="home-banner__image" src={uploaded ?? ''} lazy />;

  /** 只允许三个公开入口，由目的页继续复核门店权限。 */
  function follow() {
    switch (target) {
      case 'DAILY': return openCatalog('DAILY');
      case 'CATALOG': return openCatalog();
      case 'GUIDE': return openGuide();
    }
  }

  if (!active) return picture;
  return (
    <ShopButton variant="plain" className={art === 'RITUAL' ? 'home-banner home-banner--wide' : 'home-banner'} onClick={follow}>
      {picture}
      <View className="home-banner__caption">
        <Text className="home-banner__title">{art ? homeWords.art[art] : homeWords.artwork}</Text>
        <View className="home-banner__action">
          <Text>{homeWords.target[target]}</Text>
          <Image src={arrow} className="shop-chevron" mode="aspectFit" aria-hidden />
        </View>
      </View>
    </ShopButton>
  );
}
