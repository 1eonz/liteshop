/** 店铺身份与服务入口。模拟标识由构建环境决定，发布包不展示本地提示。 */
import type { ReactNode } from 'react';
import { Image, Text, View } from '@tarojs/components';
import brand from '../assets/icons/brand.png';
import help from '../assets/icons/help.png';
import { messages } from '../i18n';
import { openGuide } from '../navigation';
import ShopButton from './ShopButton';

/** 店铺名称由当前公开资料提供，页面标题只用于 tab 内部。 */
interface ShopHeaderProps {
  name?: string;
  /** 首页省略标题时显示品牌，二级 tab 切换为相应页面名称。 */
  title?: string;
  /** 首页可带受控搜索框，其他 tab 保持独立标题和服务入口。 */
  children?: ReactNode;
}

/** 微信导航区交给系统，这里只绘制页面内容中的品牌与服务。 */
export default function ShopHeader({ title, name, children }: ShopHeaderProps) {
  return (
    <View className="shop-header">
      {!title && <Image className="shop-header__logo" src={brand} mode="aspectFit" aria-hidden />}
      <Text className="shop-header__name">{title ?? name ?? messages.brand}</Text>
      {children && <View className="shop-header__search">{children}</View>}
      {__LOCAL_SIMULATION__ && <Text className="shop-header__local">{messages.local}</Text>}
      <ShopButton className="shop-header__help" variant="plain" onClick={() => openGuide()}>
        <Image src={help} className="shop-icon" mode="aspectFit" aria-hidden />
        <Text>{messages.help}</Text>
      </ShopButton>
    </View>
  );
}
