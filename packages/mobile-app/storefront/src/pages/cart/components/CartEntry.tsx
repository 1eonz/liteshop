/** 单个购物车行受当前列表控制，数量始终展示服务端已确认值。 */
import { Text, View } from '@tarojs/components';
import CatalogImage from '../../../features/catalog/CatalogImage';
import type { CartLine } from '@liteshop/shared-types';
import { productArt } from '../../../features/catalog/artwork';
import { Choice } from '../../../components/Feedback';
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
  const art = productArt(line);
  const visible = Boolean(line.productId && line.title);
  const max = Math.min(line.maxPerOrder, line.availableStock);
  return (
    <View className="cart-entry">
      {/* 上传图解码失败保留缩略图位置与操作，不向外部地址补图。 */}
      {art && visible && <CatalogImage className="cart-entry__art" src={art} crop />}
      <View className="shop-grow">
        {visible ? (
          <ShopButton variant="plain" className="cart-entry__title" onClick={() => openScene('product', line.productId)}>
            {line.title}
          </ShopButton>
        ) : <Text className="shop-subtitle">{cartWords.hidden}</Text>}
        {visible && <Text className="shop-note">{line.skuLabel} · {formatPrice(line.priceCents)}</Text>}
        {line.blockedReason ? <Text className="cart-entry__blocked">{line.blockedReason}</Text> : (
          <Choice checked={checked} disabled={disabled} onChange={onToggle}>{formatPrice(line.priceCents * line.quantity)}</Choice>
        )}
        <View className="shop-row">
          {visible && max > 0 ? (
            <QuantityInput value={line.quantity} max={max} disabled={changesDisabled || quantityLocked} onChange={onQuantity} />
          ) : <Text className="shop-note">{feedback.count(line.quantity)}</Text>}
          <ShopButton variant="plain" disabled={changesDisabled} onClick={onRemove}>{feedback.remove}</ShopButton>
        </View>
      </View>
    </View>
  );
}
