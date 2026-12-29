/** 首页的经营入口来自门店有效开关，行动按钮只负责切换到对应 tab 或服务分包。 */
import { Image, Text, View } from '@tarojs/components';
import type { ShopResponse } from '@liteshop/shared-types';
import ShopButton from '../../../components/ShopButton';
import { availableDepartments } from '../../../features/catalog/model';
import { openCatalog, openGuide } from '../../../navigation';
import { catalogWords } from '../../../words/catalog';
import care from '../../../assets/icons/care.png';
import health from '../../../assets/icons/health.png';
import help from '../../../assets/icons/service.png';

// 正式 H5 不复制专区入口图，也不会展示该入口。
const logos = { DAILY: care, PRIVATE: __PUBLIC_BROWSE_ONLY__ ? '' : '/artwork/private.png', OTC: health };

/** 公开条件下只能看见中性的专区入口，不显示受限商品资料或数量。 */
interface ShopEntranceProps {
  shop: ShopResponse;
  columns?: 2 | 4;
}

/** 开关独立生效，关闭一类时其余项目平分可用空间。 */
export default function ShopEntrance({ shop, columns = 4 }: ShopEntranceProps) {
  return (
    <View className={columns === 2 ? 'guide-shortcuts guide-shortcuts--two' : 'guide-shortcuts'}>
      {availableDepartments(shop).map((department) => (
        <ShopButton key={department} variant="plain" className="guide-shortcuts__item" onClick={() => openCatalog(department)}>
          <View className={iconStyle[department]}>
            <Image className="guide-shortcuts__image" src={logos[department]} mode="aspectFit" aria-hidden />
          </View>
          <Text>{catalogWords.department[department]}</Text>
        </ShopButton>
      ))}
      <ShopButton variant="plain" className="guide-shortcuts__item" onClick={() => openGuide()}>
        <View className="guide-shortcuts__badge">
          <Image className="guide-shortcuts__image" src={help} mode="aspectFit" aria-hidden />
        </View>
        <Text>{catalogWords.services}</Text>
      </ShopButton>
    </View>
  );
}

// 使用本地静态类分配图标底色，入口和素材仍以当前店的实时准入为准。
const iconStyle = {
  DAILY: 'guide-shortcuts__badge',
  PRIVATE: 'guide-shortcuts__badge guide-shortcuts__badge--private',
  OTC: 'guide-shortcuts__badge guide-shortcuts__badge--health',
};
