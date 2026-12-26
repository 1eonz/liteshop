/** 访客可以直接阅读配送和售后说明，无需预先索取手机号或微信身份。 */
import { Text, View } from '@tarojs/components';
import { GuideLinks } from '../../components/GuideLinks';
import ShopHeader from '../../components/ShopHeader';
import { messages } from '../../i18n';

/** 只呈现真实访客状态，不模拟登录、历史订单或资产。 */
export default function StorefrontAccount() {
  return (
    <View className="shop-page">
      <ShopHeader title={messages.account} />
      <View className="guide-intro">
        <Text className="shop-title">{messages.visitor}</Text>
        <Text className="shop-note">{messages.visitorHelp}</Text>
      </View>
      <GuideLinks />
    </View>
  );
}
