/** 商品目录、购物车和订单列表复用的插画空态。只展示提示并上报操作，不读门店、会话或查询状态。 */
import { Image, Text, View } from '@tarojs/components';
import empty from '../assets/icons/empty.png';
import ShopButton from './ShopButton';

/** 文案和恢复操作由场景指定。重新读取期间由调用方传入 loading 禁止重复触发。 */
interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  loading?: boolean;
}

/** 插画只作装饰。读屏直接获得空态说明和可执行按钮，两端沿用相同的主题与触摸尺寸。 */
export default function EmptyState({ title, description, actionLabel, onAction, loading }: EmptyStateProps) {
  return (
    <View className="shop-empty" aria-live="polite">
      <Image className="shop-empty__image" src={empty} mode="aspectFit" aria-hidden />
      <Text className="shop-title">{title}</Text>
      <Text className="shop-note">{description}</Text>
      <ShopButton loading={loading} onClick={onAction}>{actionLabel}</ShopButton>
    </View>
  );
}
