/** 当前商品的规格与数量选择。只上报买家选择，不发起交易或把数量写回购物车。 */
import { Text, View } from '@tarojs/components';
import type { ProductResponse, Sku } from '@liteshop/shared-types';
import { productArt } from '../../../features/catalog/artwork';
import ProductPicture from '../../../features/catalog/ProductPicture';
import QuantityInput from '../../../components/QuantityInput';
import ShopButton from '../../../components/ShopButton';
import { Notice } from '../../../components/Feedback';
import { catalogWords } from '../../../words/catalog';
import { feedback } from '../../../words/feedback';
import { formatPrice } from '../../../utils/display';

/** max 表示所选规格的当前可购上限，受库存、每单限额和营业能力共同约束。 */
interface SkuPickerProps {
  product: ProductResponse;
  sku: Sku;
  quantity: number;
  max: number;
  disabled: boolean;
  reason: string;
  onSelect: (id: string) => void;
  onQuantity: (quantity: number) => void;
}

/** 多规格可换行。选中态同时显示文字和颜色，缺货只锁定相应规格，仍可查看其他可用选择。 */
export default function SkuPicker({
  product, sku, quantity, max, disabled, reason, onSelect, onQuantity,
}: SkuPickerProps) {
  const art = productArt(product);
  return (
    <View className="shop-stack">
      <View className="shop-row product-detail__picked">
        {art && <ProductPicture src={art} className="product-detail__thumbnail" />}
        <View className="shop-grow">
          <Text className="shop-price">{formatPrice(sku.priceCents)}</Text>
          <Text className="shop-subtitle">{product.title}</Text>
          <Text className="shop-note">{catalogWords.remaining(sku.availableStock, product.maxPerOrder)}</Text>
        </View>
      </View>
      <View className="product-detail__choices">
        {product.skus.map((item) => {
          const checked = item.id === sku.id;
          const unavailable = item.availableStock < 1;
          return (
            <ShopButton
              key={item.id}
              // 直接用按钮内的规格、已选和无货文字作为读屏名称，避免自定义标签漏读可见状态。
              variant="plain"
              pressed={checked}
              className={checked ? 'product-detail__option product-detail__option--selected' : 'product-detail__option'}
              disabled={disabled || unavailable}
              onClick={() => {
                if (!checked) onSelect(item.id);
              }}
            >
              <Text>{item.label}</Text>
              {checked && <Text className="product-detail__tag">{feedback.selected}</Text>}
              {unavailable && <Text className="product-detail__tag">{catalogWords.stockEmpty}</Text>}
            </ShopButton>
          );
        })}
      </View>
      <View className="shop-row">
        <Text>{feedback.quantity}</Text>
        <QuantityInput value={quantity} max={max} disabled={disabled} onChange={onQuantity} />
      </View>
      {product.warning && <Notice text={product.warning} />}
      <Notice text={reason} />
    </View>
  );
}
