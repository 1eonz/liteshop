/** 门店公示与药学信息始终使用服务端的有效能力，离岗时不可只靠按钮颜色提示。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import type { ShopResponse } from '@liteshop/shared-types';
import { storeWords } from '../../words/store';
import ShopButton from '../../components/ShopButton';
import ContactButton from '../../platform/ContactButton';
import { localTime } from '../../utils/display';
import './store.css';

/** 完整模式用于药品详情和服务页，首屏紧凑模式仍保留资质、药师状态与咨询入口。 */
interface StoreDisclosureProps {
  shop: ShopResponse;
  expanded?: boolean;
}

/** 演示电话只作文字展示，避免误拨虚构号码。 */
export default function StoreDisclosure({ shop, expanded }: StoreDisclosureProps) {
  const [opened, setOpened] = useState(false);
  const pharmacy = shop.otcEnabled;
  return (
    <View className="store-disclosure">
      <View className="shop-row">
        <View className="shop-grow">
          <Text className="store-disclosure__name">{shop.qualification || storeWords.pendingNotice}</Text>
          {pharmacy && (
            <Text className={shop.pharmacistOnDuty ? 'store-disclosure__status' : 'store-disclosure__status--off'}>
              {shop.pharmacistOnDuty ? storeWords.onDuty : storeWords.offDuty}
            </Text>
          )}
        </View>
        {!expanded && (
          <ShopButton variant="plain" className="store-disclosure__toggle" onClick={() => setOpened(!opened)}>
            {pharmacy ? storeWords.consult : storeWords.help}
          </ShopButton>
        )}
      </View>
      {(expanded || opened) && (
        <View className="store-disclosure__details">
          {shop.privateEnabled && shop.privateUntil && (
            <Text className="shop-note">{storeWords.privateUntil} {localTime(shop.privateUntil)}</Text>
          )}
          {pharmacy && shop.otcUntil && <Text className="shop-note">{storeWords.otcUntil} {localTime(shop.otcUntil)}</Text>}
          {pharmacy && (
            <>
              {shop.pharmacyNotice && <Text className="shop-note">{shop.pharmacyNotice}</Text>}
              <Text className="shop-note">{storeWords.pharmacistAdvice}</Text>
            </>
          )}
          <Text className="shop-note">
            {shop.customerPhone ? storeWords.servicePhone + ' ' + shop.customerPhone : storeWords.phonePending}
          </Text>
          <ContactButton />
        </View>
      )}
    </View>
  );
}
