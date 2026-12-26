/** 规格选择、加购和直接购买。授权成功后等待用户再次确认，不自动执行之前的写请求。 */
import { useState, type ReactNode } from 'react';
import { Text, View } from '@tarojs/components';
import type { LineInput, ProductResponse, ShopResponse, Sku } from '@liteshop/shared-types';
import { quantityLimit } from '../../../features/catalog/model';
import { LoginPanel } from '../../../features/store/Access';
import { useBuyer } from '../../../store/session';
import { openCheckout, switchSection } from '../../../navigation';
import { useDebounceAction } from '../../../hooks/useDebounceAction';
import { cartService } from '../../../services/cart';
import { queryClient } from '../../../api/query';
import { catalogWords } from '../../../words/catalog';
import { feedback } from '../../../words/feedback';
import { storeWords } from '../../../words/store';
import { formatPrice } from '../../../utils/display';
import { ActionBar, Notice } from '../../../components/Feedback';
import ShopButton from '../../../components/ShopButton';
import QuantityInput from '../../../components/QuantityInput';

/** 规格与数量由详情页持有，避免登录刷新期间丢失选择。插槽呈现购买前必须阅读的审核资料。 */
interface PurchaseOptionsProps {
  product: ProductResponse;
  shop: ShopResponse;
  sku: Sku;
  onSelect: (id: string) => void;
  quantity: number;
  onQuantity: (quantity: number) => void;
  children: ReactNode;
}

/** 服务端确认加购后同步标记购物车过期。未成功的写意图保持原参数和请求标识可重试。 */
export default function PurchaseOptions({
  product, shop, sku, onSelect, quantity, onQuantity, children,
}: PurchaseOptionsProps) {
  const { session, scope } = useBuyer();
  const [login, setLogin] = useState(false);
  const [added, setAdded] = useState(false);
  const add = useDebounceAction((line: LineInput, id) =>
    cartService.set(line.skuId, { mode: 'ADD', quantity: line.quantity }, id), 300);
  const max = quantityLimit(product, sku, shop.pharmacistOnDuty);
  const blocked = quantity < 1 || quantity > max;
  const offDuty = product.department === 'OTC' && !shop.pharmacistOnDuty;

  /** 两个入口都走原规格授权，直接购买只转到报价，不修改购物车。 */
  function handlePurchase(direct: boolean) {
    if (blocked || add.busy) return;
    if (!session) {
      setLogin(true);
      return;
    }
    const line = { skuId: sku.id, quantity };
    if (direct) {
      void openCheckout({ items: [line], fromCart: false });
      return;
    }
    setAdded(false);
    void add.run(line).then((cart) => {
      if (!cart) return;
      setAdded(true);
      void queryClient.invalidateQueries({ queryKey: ['buyer', scope, 'cart'] });
    });
  }

  return (
    <>
      <View className="shop-section shop-stack">
        <View className="shop-row">
          <Text className="shop-price">{formatPrice(sku.priceCents)}</Text>
          <Text className="shop-note">{catalogWords.remaining(sku.availableStock, product.maxPerOrder)}</Text>
        </View>
        <Text className="shop-subtitle">{catalogWords.specification}</Text>
        <View className="product-detail__choices">
          {product.skus.map((item) => (
            <ShopButton
              key={item.id}
              variant={item.id === sku.id ? 'solid' : 'soft'}
              disabled={add.busy}
              onClick={() => {
                add.clearError();
                setAdded(false);
                onSelect(item.id);
              }}
            >
              {item.label}
            </ShopButton>
          ))}
        </View>
        <View className="shop-row">
          <Text>{feedback.quantity}</Text>
          <QuantityInput value={quantity} max={max} disabled={add.busy} onChange={onQuantity} />
        </View>
        {blocked && <Notice text={offDuty ? storeWords.offDuty : catalogWords.stockOut} />}
      </View>
      {children}
      <Notice text={add.error} />
      {added && <Notice text={catalogWords.added} positive />}
      <ActionBar>
        {login && !session ? <LoginPanel shop={shop} onDismiss={() => setLogin(false)} /> : (
          <View className="product-detail__actions">
            <ShopButton variant="plain" onClick={() => switchSection('cart')}>{catalogWords.goCart}</ShopButton>
            <ShopButton disabled={blocked} loading={add.busy} variant="soft" onClick={() => handlePurchase(false)}>
              {catalogWords.add}
            </ShopButton>
            <ShopButton disabled={blocked || add.busy} onClick={() => handlePurchase(true)}>{catalogWords.buy}</ShopButton>
          </View>
        )}
      </ActionBar>
    </>
  );
}
