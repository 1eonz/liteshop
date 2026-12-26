/** 确认页与订单详情共用同一履约清单，服务端裁剪后的分组不能用于重新计算原订单总额。 */
import { Image, Text, View } from '@tarojs/components';
import type { DeliveryGroup, QuoteResponse } from '@liteshop/shared-types';
import { productArt } from '../catalog/artwork';
import { catalogWords } from '../../words/catalog';
import { checkoutWords } from '../../words/checkout';
import { formatPrice } from '../../utils/display';
import './groups.css';

/** 总额与可见分组分别传入，避免未声明的历史订单出现错误合计。 */
interface OrderGroupsProps {
  groups: DeliveryGroup[];
  totals: Pick<QuoteResponse, 'subtotalCents' | 'freightCents' | 'totalCents'>;
}

/** 每个履约组单独列出运费、包装要求和件数。所有价格均从整数分格式化。 */
export default function OrderGroups({ groups, totals }: OrderGroupsProps) {
  return (
    <View>
      {groups.map((group) => (
        <View className="shop-section" key={group.department}>
          <View className="shop-row">
            <Text className="shop-subtitle">{catalogWords.department[group.department]}{checkoutWords.package}</Text>
            <Text>{checkoutWords.freight} {formatPrice(group.freightCents)}</Text>
          </View>
          <Text className="shop-note">{group.packaging}</Text>
          {group.items.map((item) => {
            const art = productArt(item.imageKey);
            return (
              <View key={item.skuId} className="order-line">
                {art && <Image className="order-line__image" src={art} mode="aspectFill" aria-hidden />}
                <View className="shop-grow">
                  <Text className="shop-subtitle">{item.title}</Text>
                  <Text className="shop-note">{item.skuLabel}</Text>
                  <Text>{formatPrice(item.priceCents)} × {item.quantity}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ))}
      <View className="shop-section shop-stack">
        <View className="shop-row"><Text>{checkoutWords.subtotal}</Text><Text>{formatPrice(totals.subtotalCents)}</Text></View>
        <View className="shop-row"><Text>{checkoutWords.freight}</Text><Text>{formatPrice(totals.freightCents)}</Text></View>
        <View className="shop-row">
          <Text className="shop-subtitle">{checkoutWords.total}</Text>
          <Text className="shop-price">{formatPrice(totals.totalCents)}</Text>
        </View>
      </View>
    </View>
  );
}
