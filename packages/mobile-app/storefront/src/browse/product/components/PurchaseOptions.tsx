/** 商品正文只读摘要，选择、授权和最终提交在抽屉内分开处理。实际规格与数量由详情页持有。 */
import { useState, type ReactNode } from 'react';
import { Image, Text, View } from '@tarojs/components';
import type { LineInput, ProductResponse, ShopResponse, Sku } from '@liteshop/shared-types';
import { quantityLimit } from '../../../features/catalog/model';
import { LoginPanel } from '../../../features/store/Access';
import StoreDisclosure from '../../../features/store/StoreDisclosure';
import { useBuyer } from '../../../store/session';
import { switchSection } from '../../../navigation';
import { useCheckoutNavigation } from '../../../features/cart/useCheckoutNavigation';
import { useDebounceAction } from '../../../hooks/useDebounceAction';
import { usePageActive } from '../../../hooks/usePageActive';
import { cartService } from '../../../services/cart';
import { queryClient } from '../../../api/query';
import { catalogWords } from '../../../words/catalog';
import { feedback } from '../../../words/feedback';
import { storeWords } from '../../../words/store';
import { ActionBar, Notice } from '../../../components/Feedback';
import ShopButton from '../../../components/ShopButton';
import BottomDrawer from '../../../platform/BottomDrawer';
import next from '../../../assets/icons/next.png';
import help from '../../../assets/icons/help.png';
import cartIcon from '../../../assets/tab/cart.png';
import SkuPicker from './SkuPicker';

/** 调用方提供当前选择和审核资料。登录后重新查商品期间只允许阅读，不以旧价格继续交易。 */
interface PurchaseOptionsProps {
  product: ProductResponse;
  shop: ShopResponse;
  sku: Sku;
  verifying: boolean;
  onSelect: (id: string) => void;
  quantity: number;
  onQuantity: (quantity: number) => void;
  children: ReactNode;
}

/** 对不同不可售条件给出独立解释。无货只作用于选中规格，允许切换到本商品仍可购买的规格。 */
function blockedReason(offDuty: boolean, available: boolean, stock: number, overLimit: boolean) {
  if (offDuty) return storeWords.offDuty;
  if (stock < 1) return catalogWords.stockOut;
  if (!available) return catalogWords.unavailable;
  return overLimit ? catalogWords.adjust : '';
}

/** 打开、关闭和首次登录不会发出购买请求。失败保留选择与同一次重试的标识，成功才标记购物车过期。 */
export default function PurchaseOptions({
  product, shop, sku, onSelect, quantity, onQuantity, children, verifying,
}: PurchaseOptionsProps) {
  const { session, scope } = useBuyer();
  const active = usePageActive();
  const [drawer, setDrawer] = useState<'options' | 'login' | 'contact'>();
  const [authorizing, setAuthorizing] = useState(false);
  const [added, setAdded] = useState(false);
  const navigation = useCheckoutNavigation();
  const add = useDebounceAction((line: LineInput, id) =>
    cartService.set(line.skuId, { mode: 'ADD', quantity: line.quantity }, id), 300);
  const max = quantityLimit(product, sku, shop.pharmacistOnDuty);
  const offDuty = product.department === 'OTC' && !shop.pharmacistOnDuty;
  const reason = blockedReason(offDuty, product.available, sku.availableStock, quantity < 1 || quantity > max);
  const busy = add.busy || authorizing || navigation.navigating || verifying;
  const loggingIn = drawer === 'login' && !session;
  const contact = drawer === 'contact';
  const canShop = !offDuty && product.available && product.skus.some((item) => item.availableStock > 0);

  /** 正文两个购买入口只打开抽屉，访客可在同一层直接授权，规格入口则先完整展示两种操作。 */
  function openPurchase() {
    if (busy || drawer || !canShop) return;
    setAdded(false);
    setDrawer(session ? 'options' : 'login');
  }

  /** 调整输入时舍弃针对上一规格或数量的提示，保留未改变的服务器信息。 */
  function resetNotice() {
    add.clearError();
    setAdded(false);
  }

  /** 仅抽屉内的第二次主动操作允许加购或进入确认页。导航和请求互斥，连击不会重复压栈。 */
  function handlePurchase(direct: boolean) {
    if (reason || busy || navigation.blocked() || !drawer || contact) return;
    if (!session) {
      setDrawer('login');
      return;
    }
    const line = { skuId: sku.id, quantity };
    resetNotice();
    if (direct) {
      setDrawer(undefined);
      navigation.checkout({ items: [line], fromCart: false });
      return;
    }
    void add.run(line).then((cart) => {
      if (!cart) return;
      setDrawer(undefined);
      setAdded(true);
      void queryClient.invalidateQueries({ queryKey: ['buyer', scope, 'cart'] });
    });
  }

  /** 显式关闭保留当前规格，已发出的写入仍由原锁跟踪；再次打开前不能重复提交。 */
  function closeDrawer() {
    setDrawer(undefined);
  }

  return (
    <>
      {drawer && active && (
        <BottomDrawer
          title={contact ? storeWords.official : catalogWords.specification}
          onClose={closeDrawer}
          scrollTo={loggingIn || add.error ? 'product-purchase-end' : undefined}
        >
          {contact ? <StoreDisclosure shop={shop} expanded /> : (
            <>
              <SkuPicker
                product={product}
                sku={sku}
                max={max}
                quantity={quantity}
                reason={reason}
                disabled={busy}
                onSelect={(id) => {
                  resetNotice();
                  onSelect(id);
                }}
                onQuantity={(value) => {
                  resetNotice();
                  onQuantity(value);
                }}
              />
              {loggingIn ? (
                <LoginPanel shop={shop} onBusyChange={setAuthorizing} onDismiss={() => setDrawer('options')} />
              ) : (
                <>
                  <Notice text={add.error || (verifying ? feedback.loading : '')} positive={verifying} />
                  <View className="shop-actions">
                    {/* 再次加购遵守 300 毫秒冷却；买家仍可直接购买或返回选规格。 */}
                    <ShopButton variant="soft" disabled={busy || add.cooling || !!reason} loading={add.busy} onClick={() => handlePurchase(false)}>
                      {catalogWords.add}
                    </ShopButton>
                    <ShopButton disabled={busy || !!reason} onClick={() => handlePurchase(true)}>{catalogWords.buy}</ShopButton>
                  </View>
                </>
              )}
              <View id="product-purchase-end" />
            </>
          )}
        </BottomDrawer>
      )}
      <View className="shop-section product-detail__purchase">
        <Text className="product-detail__stock">{catalogWords.remaining(sku.availableStock, product.maxPerOrder)}</Text>
        <ShopButton
          className="product-detail__summary"
          variant="plain"
          disabled={busy}
          onClick={() => {
            resetNotice();
            setDrawer('options');
          }}
        >
          <Text className="shop-subtitle">{catalogWords.specification}</Text>
          <Text className="product-detail__selection">{catalogWords.selected(sku.label, quantity)}</Text>
          <Image className="shop-chevron" src={next} mode="aspectFit" aria-hidden />
        </ShopButton>
        <Notice text={reason} />
      </View>
      {children}
      <ActionBar>
        {!drawer && <Notice text={added ? catalogWords.added : add.error} positive={added} />}
        <View className="product-detail__actions">
          {/* 图标和可读名称保留在同一个按钮内，次要导航只占文字所需宽度。 */}
          <ShopButton variant="plain" disabled={busy} onClick={() => setDrawer('contact')}>
            <Image src={help} className="shop-icon" mode="aspectFit" aria-hidden />
            <Text>{catalogWords.contact}</Text>
          </ShopButton>
          <ShopButton variant="plain" disabled={busy} onClick={() => switchSection('cart')}>
            <Image src={cartIcon} className="shop-icon" mode="aspectFit" aria-hidden />
            <Text>{catalogWords.goCart}</Text>
          </ShopButton>
          <ShopButton disabled={busy || !canShop} loading={add.busy} variant="soft" onClick={openPurchase}>{catalogWords.add}</ShopButton>
          <ShopButton disabled={busy || !canShop} onClick={openPurchase}>{catalogWords.buy}</ShopButton>
        </View>
      </ActionBar>
    </>
  );
}
