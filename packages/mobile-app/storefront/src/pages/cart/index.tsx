/** 访客购物车不保存模拟项目，提供返回公开浏览页的实际入口。 */
import { Image, Text, View } from '@tarojs/components';
import empty from '../../assets/icons/empty.png';
import ShopButton from '../../components/ShopButton';
import ShopHeader from '../../components/ShopHeader';
import { messages } from '../../i18n';
import { switchSection } from '../../navigation';

/** 空态采用可见文字说明，图形对读屏隐藏。 */
export default function StorefrontCart() {
  return (
    <View className="shop-page">
      <ShopHeader title={messages.cart} />
      <View className="shop-empty">
        <Image className="shop-empty__image" src={empty} mode="aspectFit" aria-hidden />
        <Text className="shop-title">{messages.emptyCart}</Text>
        <Text className="shop-note">{messages.emptyCartBody}</Text>
        <ShopButton onClick={() => switchSection('home')}>{messages.continue}</ShopButton>
      </View>
    </View>
  );
}
