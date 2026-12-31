/** 单个购物车行受当前列表控制，数量始终展示服务端已确认值。 */
import { Image, Text, View } from '@tarojs/components';
import CatalogImage from '../../../features/catalog/CatalogImage';
import type { CartLine } from '@liteshop/shared-types';
import { productArt } from '../../../features/catalog/artwork';
import unavailable from '../../../assets/icons/blocked.png';
import remove from '../../../assets/icons/remove.png';
import CartChoice from './CartChoice';
import QuantityInput from '../../../components/QuantityInput';
import ShopButton from '../../../components/ShopButton';
import { cartWords } from '../../../words/cart';
import { feedback } from '../../../words/feedback';
import { formatPrice } from '../../../utils/display';
import { openScene } from '../../../navigation';

/** 行组件只上报选中、调整数量和删除意图，受阻项不暴露购买或勾选入口。 */
interface CartEntryProps {
  line: CartLine;
  checked: boolean;
  disabled: boolean;
  /** 写操作冷却只限制数量和移除，不延迟本地勾选。 */
  changesDisabled: boolean;
  /** 药师离岗只禁用数量，不能因此阻止买家移除药品。 */
  quantityLocked: boolean;
  onToggle: (checked: boolean) => void;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}

/** 受限项仅保留说明与删除。可见但超量的行仍能手动调整。 */
export default function CartEntry({
  line, checked, disabled, changesDisabled, quantityLocked, onToggle, onQuantity, onRemove,
}: CartEntryProps) {
  const visible = Boolean(line.productId && line.title);
  const art = visible && productArt(line);
  const max = Math.min(line.maxPerOrder, line.availableStock);
  return (
    <View className="cart-entry">
      {/* 每行左边都保留同宽的选择区。不可选时只显示停用符号，不把受限信息放到读屏标签。 */}
      {line.blockedReason || !visible ? (
        <View className="cart-choice__target" aria-hidden>
          <Image className="shop-icon" src={unavailable} mode="aspectFit" />
        </View>
      ) : (
        <CartChoice
          checked={checked}
          disabled={disabled}
          label={cartWords.choose(line.title, line.skuLabel)}
          onChange={onToggle}
        />
      )}
      {art && <CatalogImage className="cart-entry__art" src={art} crop lazy />}
      <View className="shop-grow">
        <View className="cart-entry__heading">
          {visible ? (
            <ShopButton variant="plain" className="cart-entry__title" onClick={() => openScene('product', line.productId)}>
              <Text className="cart-entry__name">{line.title}</Text>
              <Text className="cart-entry__sku">{line.skuLabel}</Text>
            </ShopButton>
          ) : <Text className="shop-subtitle">{cartWords.hidden}</Text>}
          <ShopButton variant="plain" className="cart-entry__remove" label={feedback.remove} disabled={changesDisabled} onClick={onRemove}>
            <Image className="shop-icon" src={remove} mode="aspectFit" aria-hidden />
          </ShopButton>
        </View>
        {!!line.blockedReason && <Text className="cart-entry__blocked">{line.blockedReason}</Text>}
        {/* 单价只出现一次，已选件数和总金额由底部结算区显示。缺货仍保留原数量供买家核对。 */}
        <View className="cart-entry__amount">
          {visible && <Text className="cart-entry__price">{formatPrice(line.priceCents)}</Text>}
          {visible && max > 0 ? (
            <QuantityInput value={line.quantity} max={max} disabled={changesDisabled || quantityLocked} onChange={onQuantity} />
          ) : <Text className="shop-note">{feedback.count(line.quantity)}</Text>}
        </View>
      </View>
    </View>
  );
}
