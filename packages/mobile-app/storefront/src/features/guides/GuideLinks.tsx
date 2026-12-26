/** 公开主题与图标显式对应，短入口、列表和搜索结果复用同一组导航。 */
import { Image, Text, View } from '@tarojs/components';
import health from '../../assets/icons/health.png';
import care from '../../assets/icons/care.png';
import delivery from '../../assets/icons/delivery.png';
import service from '../../assets/icons/service.png';
import next from '../../assets/icons/next.png';
import { matchGuides, type GuideKey } from './model';
import { messages } from '../../i18n';
import { openGuide } from '../../navigation';
import ShopButton from '../../components/ShopButton';

const icons = { health, care, delivery, service };

/** 调用方控制检索文本和选中后的行为。 */
interface GuideLinksProps {
  query?: string;
  /** 服务分包内直接更新同页主题，避免连续阅读时不断压入页面栈。 */
  onSelect?: (key: GuideKey) => void;
}

/** 显示匹配主题与一句描述，找不到时原地提供查询建议。 */
export function GuideLinks({ query = '', onSelect = openGuide }: GuideLinksProps) {
  const keys = matchGuides(query);
  if (!keys.length) {
    return (
      <View className="shop-empty">
        <Text className="shop-title">{messages.noResult}</Text>
        <Text className="shop-note">{messages.noResultBody}</Text>
      </View>
    );
  }
  return (
    <View className="guide-list">
      {keys.map((key) => (
        <ShopButton key={key} variant="plain" className="guide-list__link" onClick={() => onSelect(key)}>
          <Image className="guide-shortcuts__image" src={icons[key]} mode="aspectFit" aria-hidden />
          <View className="guide-list__content">
            <Text className="shop-subtitle">{messages.topics[key].title}</Text>
            <Text className="shop-note">{messages.topics[key].subtitle}</Text>
          </View>
          <Image src={next} className="shop-chevron" mode="aspectFit" aria-hidden />
        </ShopButton>
      ))}
    </View>
  );
}
