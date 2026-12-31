/** 确认页与订单详情共用同一履约清单，服务端裁剪后的分组不能用于重新计算原订单总额。 */
import { Text, View } from '@tarojs/components';
import CatalogImage from '../catalog/CatalogImage';
import type { DeliveryGroup, QuoteResponse } from '@liteshop/shared-types';
import { productArt } from '../catalog/artwork';
import { catalogWords } from '../../words/catalog';
import { checkoutWords } from '../../words/checkout';
import { memberWords } from '../../words/membership';
import { formatPrice } from '../../utils/display';
import './groups.css';

/** 总额与可见分组分别传入，避免未声明的历史订单出现错误合计。 */
interface OrderGroupsProps {
  groups: DeliveryGroup[];
  totals: Pick<QuoteResponse, 'subtotalCents' | 'freightCents' | 'totalCents' | 'discountCents'>;
}

/** 每个履约组单独列出运费、包装要求和件数。所有价格均从整数分格式化。 */
export default function OrderGroups({ groups, totals }: OrderGroupsProps) {
  return (
    <View className="order-groups">
      {groups.map((group) => (
        <View className="shop-section" key={group.department}>
          <View className="shop-row">
            <Text className="shop-subtitle">{catalogWords.department[group.department]}{checkoutWords.package}</Text>
            <Text>{checkoutWords.freight} {formatPrice(group.freightCents)}</Text>
          </View>
          <Text className="shop-note">{group.packaging}</Text>
          {group.items.map((item) => {
            const art = productArt(item);
            return (
              <View key={item.skuId} className="order-line">
                {/* 原图被停用时仍显示原单规格和成交条款，不能阻断查单和售后。 */}
                {art && <CatalogImage className="order-line__image" src={art} crop />}
                <View className="shop-grow">
                  <Text className="shop-subtitle">{item.title}</Text>
                  <Text className="shop-note">{item.skuLabel}</Text>
                  <Text className="order-line__unit">{formatPrice(item.priceCents)} × {item.quantity}</Text>
                  {/* 整行优惠只扣一次。分摊的分值直接读取服务端，不按件平均舍入。 */}
                  {Boolean(item.discountCents) && (
                    <View>
                      <Text className="shop-note">{memberWords.discount} {formatPrice(item.discountCents ?? 0)}</Text>
                      <Text>{memberWords.net} {formatPrice(item.priceCents * item.quantity - (item.discountCents ?? 0))}</Text>
                    </View>
                  )}
                </View>
                {/* 历史原单可能未存单件重量和成交条款，不能使用今天的在售资料回填。长条款在图下占满一行。 */}
                {item.weightGrams !== undefined && item.weightGrams > 0 && (
                  <Text className="shop-note order-line__note">{checkoutWords.perUnitWeight(item.weightGrams)}</Text>
                )}
                {item.returnPolicy && <Text className="shop-note order-line__note">{catalogWords.returns} · {item.returnPolicy}</Text>}
              </View>
            );
          })}
        </View>
      ))}
      <View className="shop-section shop-stack order-groups__totals">
        {Boolean(totals.discountCents) && (
          <View className="shop-row"><Text>{memberWords.total}</Text><Text>{formatPrice(totals.discountCents ?? 0)}</Text></View>
        )}
        <View className="shop-row">
          <Text>{totals.discountCents ? memberWords.subtotal : checkoutWords.subtotal}</Text>
          <Text>{formatPrice(totals.subtotalCents)}</Text>
        </View>
        <View className="shop-row"><Text>{checkoutWords.freight}</Text><Text>{formatPrice(totals.freightCents)}</Text></View>
        <View className="shop-row">
          <Text className="shop-subtitle">{checkoutWords.total}</Text>
          <Text className="shop-price">{formatPrice(totals.totalCents)}</Text>
        </View>
      </View>
    </View>
  );
}
