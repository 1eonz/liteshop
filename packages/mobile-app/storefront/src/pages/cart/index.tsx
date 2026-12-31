/** 购物车页面以服务端回传清单为准。选中状态只在本次访问内生效，禁止对受阻项报价。 */
import { Text, View } from '@tarojs/components';
import type { CartLine, ShopResponse } from '@liteshop/shared-types';
import EmptyState from '../../components/EmptyState';
import ShopButton from '../../components/ShopButton';
import { ActionBar, Notice, Waiting } from '../../components/Feedback';
import StoreScreen from '../../features/store/StoreScreen';
import { AgePanel } from '../../features/store/Access';
import { useBuyer } from '../../store/session';
import { errorText } from '../../api/protocol';
import { cartCheckState, isOtcEditBlocked, productLimitConflicts, summarizeCart } from '../../features/cart/model';
import { messages } from '../../i18n';
import { feedback } from '../../words/feedback';
import { cartWords } from '../../words/cart';
import { storeWords } from '../../words/store';
import { formatPrice } from '../../utils/display';
import { switchSection } from '../../navigation';
import CartEntry from './components/CartEntry';
import CartChoice from './components/CartChoice';
import { useCart } from './useCart';
import './index.css';

/** 门店开关仅决定是否展示重新声明，无销售资质时仍可移除受限行。 */
interface BuyerCartProps {
  shop: ShopResponse;
}

/** 先按门店经营状态分组，再从已核实的清单派生可结算件数。 */
function BuyerCart({ shop }: BuyerCartProps) {
  const pass = useBuyer((state) => state.pass);
  const {
    cart, excluded, setExcluded, apply, checkout, reload, disabled, changesDisabled, message, saving, navigating,
  } = useCart();

  /** 每行的选择与数量回调只操作当前规格。 */
  function renderLine(line: CartLine) {
    return (
      <CartEntry
        key={line.skuId}
        line={line}
        checked={!excluded.includes(line.skuId)}
        disabled={disabled}
        changesDisabled={changesDisabled}
        quantityLocked={isOtcEditBlocked(line, shop.pharmacistOnDuty)}
        onQuantity={(quantity) => apply({ skuId: line.skuId, quantity })}
        onRemove={() => apply({ skuId: line.skuId })}
        onToggle={(checked) => setExcluded((current) =>
          checked ? current.filter((id) => id !== line.skuId) : [...current, line.skuId])}
      />
    );
  }

  if (cart.isPending) return <Waiting />;
  if (cart.isError) return <Notice text={errorText(cart.error)} onRetry={reload} retrying={cart.isFetching} />;
  // 公示与购物车响应可能错开。药师一旦离岗就收起勾选并禁用改量，保留服务端已有的受阻原因。
  const lines = cart.data.items.map((line) =>
    !line.blockedReason && isOtcEditBlocked(line, shop.pharmacistOnDuty)
      ? { ...line, blockedReason: storeWords.offDuty }
      : line);
  // 只有服务端明确返回空数组才展示空车。即使所有行都已受阻，也要保留逐行处理和删除入口。
  if (!lines.length) return (
    <EmptyState
      title={messages.emptyCart}
      description={messages.emptyCartBody}
      actionLabel={messages.continue}
      onAction={() => switchSection('home')}
    />
  );
  const usable = lines.filter((line) => !line.blockedReason);
  const blocked = lines.filter((line) => line.blockedReason);
  const { items, count, cents } = summarizeCart(lines, excluded);
  const selection = cartCheckState(items.length, usable.length);
  const availableCount = usable.reduce((total, line) => total + line.quantity, 0);
  const tooMany = items.length > 50;
  const conflicts = productLimitConflicts(usable, excluded);
  const overLimit = conflicts.length > 0;

  return (
    <>
      <Notice text={message} onRetry={reload} retrying={cart.isFetching} />
      {!!usable.length && (
        <View className="cart-group">
          <View className="cart-group__heading">
            <CartChoice
              checked={selection}
              disabled={disabled}
              caption={cartWords.selectAll}
              label={selection === true ? cartWords.undoAll : cartWords.selectAll}
              onChange={(checked) => setExcluded(checked ? [] : usable.map((line) => line.skuId))}
            />
            <Text className="cart-group__count">{cartWords.allowed} · {feedback.count(availableCount)}</Text>
          </View>
          {conflicts.map((group) => (
            <Notice key={group.productId} text={cartWords.productLimit(group.title, group.count, group.limit)} />
          ))}
          {usable.map(renderLine)}
        </View>
      )}
      {!!blocked.length && (
        <View className="cart-group cart-group--blocked">
          <Text className="cart-group__heading shop-subtitle">{cartWords.blocked}</Text>
          {blocked.map(renderLine)}
          {/* 旧声明可能提前失效。只为服务端已遮蔽的专区行提供重申，不把普通库存不足解释成撤权。 */}
          {shop.privateEnabled && blocked.some((line) => line.department === 'PRIVATE' && (!pass || !line.productId)) &&
            <AgePanel onDismiss={() => switchSection('home')} />}
        </View>
      )}
      <ActionBar tab>
        <View className="cart-total" aria-live="polite">
          <View className="cart-total__price">
            <Text>{cartWords.summary}</Text>
            <Text className="shop-price">{formatPrice(cents)}</Text>
          </View>
          <Text className="cart-total__hint">
            {saving ? cartWords.saving : cartWords.selected(count) + ' · ' + cartWords.shipping}
          </Text>
          {tooMany && <Text className="cart-entry__blocked">{cartWords.overLimit}</Text>}
          {overLimit && <Text className="cart-entry__blocked">{cartWords.adjust}</Text>}
        </View>
        <ShopButton className="cart-submit" loading={navigating} disabled={!count || tooMany || overLimit || disabled} onClick={() => checkout(items)}>
          {cartWords.checkout}
        </ShopButton>
      </ActionBar>
    </>
  );
}

/** 需要登录才能加载本人购物车，不能把未登录误报为空车。 */
export default function StorefrontCart() {
  return <StoreScreen tab="cart" buyerOnly>{(shop) => <BuyerCart shop={shop} />}</StoreScreen>;
}
