/** 轮播与广告共用的中性素材。跳转从站内导航选择，不执行布局提供的网址或其他参数。 */
import { Image, Text, View } from '@tarojs/components';
import type { StoreBanner } from '@liteshop/shared-types';
import ShopButton from '../../../components/ShopButton';
import { openCatalog, openGuide } from '../../../navigation';
import { homeWords } from '../../../words/home';
import ritual from '../../../assets/ritual.jpg';
import care from '../../../assets/care.jpg';
import health from '../../../assets/health.jpg';
import arrow from '../../../assets/icons/arrow.png';

const pictures = { RITUAL: ritual, CARE: care, HEALTH: health };

/** 非当前轮播帧只显示静物图，不创建可聚焦的隐藏跳转按钮。 */
interface HomeBannerProps {
  banner: StoreBanner;
  active?: boolean;
}

/** 宽幅静物图的左侧有独立留白，其他图片统一用下方图注，保证文字与背景有足够对比度。 */
export default function HomeBanner({ banner, active = true }: HomeBannerProps) {
  const { art, target } = banner;
  const picture = <Image className="home-banner__image" src={pictures[art]} mode="aspectFill" aria-hidden />;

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
        <Text className="home-banner__title">{homeWords.art[art]}</Text>
        <View className="home-banner__action">
          <Text>{homeWords.target[target]}</Text>
          <Image src={arrow} className="shop-chevron" mode="aspectFit" aria-hidden />
        </View>
      </View>
    </ShopButton>
  );
}
