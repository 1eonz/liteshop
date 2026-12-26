/** 购物车页面以服务端回传清单为准。选中状态只在本次访问内生效，禁止对受阻项报价。 */
import { useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import { useQuery } from '@tanstack/react-query';
import type { CartLine, ShopResponse } from '@liteshop/shared-types';
import empty from '../../assets/icons/empty.png';
import ShopButton from '../../components/ShopButton';
import { ActionBar, Notice, Waiting } from '../../components/Feedback';
import StoreScreen from '../../features/store/StoreScreen';
import { AgePanel } from '../../features/store/Access';
import { useBuyer } from '../../store/session';
import { usePageReadable } from '../../hooks/usePageActive';
import { queryClient } from '../../api/query';
import { errorText } from '../../api/protocol';
import { isOtcEditBlocked, productLimitConflicts, summarizeCart } from '../../features/cart/model';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { cartService } from '../../services/cart';
import { messages } from '../../i18n';
import { feedback } from '../../words/feedback';
import { cartWords } from '../../words/cart';
import { storeWords } from '../../words/store';
import { formatPrice } from '../../utils/display';
import { openCheckout, switchSection } from '../../navigation';
import CartEntry from './components/CartEntry';
import './index.css';

/** 空状态只在购物车接口明确返回空数组时显示。 */
function EmptyCart() {
  return (
    <View className="shop-empty">
      <Image className="shop-empty__image" src={empty} mode="aspectFit" aria-hidden />
      <Text className="shop-title">{messages.emptyCart}</Text>
      <Text className="shop-note">{messages.emptyCartBody}</Text>
      <ShopButton onClick={() => switchSection('home')}>{messages.continue}</ShopButton>
    </View>
  );
}

/** 前端操作意图，不带目标数量表示移除一行。 */
interface CartChange {
  skuId: string;
  quantity?: number;
}

/** 门店开关仅决定是否展示重新声明，无销售资质时仍可移除受限行。 */
interface BuyerCartProps {
  shop: ShopResponse;
}

/** 写入共用一把锁，避免多行同时操作时旧响应覆盖最新清单。 */
function BuyerCart({ shop }: BuyerCartProps) {
  const { scope, pass } = useBuyer();
  const active = usePageReadable();
  const [excluded, setExcluded] = useState<string[]>([]);
  const key = ['buyer', scope, 'cart'];
  const cart = useQuery({ queryKey: key, queryFn: ({ signal }) => cartService.read(signal), enabled: active });
  const change = useDebounceAction(({ skuId, quantity }: CartChange, id) => {
    if (quantity === undefined) return cartService.remove(skuId, id);
    return cartService.set(skuId, { mode: 'SET', quantity }, id);
  }, 500);

  /** 写入成功后只用新清单，阻止旧查询覆盖；删除的规格再次加购时默认重新选中。 */
  function apply(input: CartChange) {
    void change.run(input).then((result) => {
      if (!result) return;
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, result);
      if (input.quantity === undefined) setExcluded((previous) => previous.filter((id) => id !== input.skuId));
    });
  }

  /** 每行的选择与数量回调只操作当前规格。 */
  function renderLine(line: CartLine) {
    return (
      <CartEntry
        key={line.skuId}
        line={line}
        checked={!excluded.includes(line.skuId)}
        disabled={change.busy}
        quantityLocked={isOtcEditBlocked(line, shop.pharmacistOnDuty)}
        onQuantity={(quantity) => apply({ skuId: line.skuId, quantity })}
        onRemove={() => apply({ skuId: line.skuId })}
        onToggle={(checked) => setExcluded((current) =>
          checked ? current.filter((id) => id !== line.skuId) : [...current, line.skuId])}
      />
    );
  }

  if (cart.isPending) return <Waiting />;
  if (cart.isError) return <Notice text={errorText(cart.error)} onRetry={() => void cart.refetch()} />;
  // 公示与购物车响应可能错开。药师一旦离岗就收起勾选并禁用改量，保留服务端已有的受阻原因。
  const lines = cart.data.items.map((line) =>
    !line.blockedReason && isOtcEditBlocked(line, shop.pharmacistOnDuty)
      ? { ...line, blockedReason: storeWords.offDuty }
      : line);
  if (!lines.length) return <EmptyCart />;
  const usable = lines.filter((line) => !line.blockedReason);
  const blocked = lines.filter((line) => line.blockedReason);
  const { items, count, cents } = summarizeCart(lines, excluded);
  const all = usable.length === items.length;
  const tooMany = items.length > 50;
  const conflicts = productLimitConflicts(usable, excluded);
  const overLimit = conflicts.length > 0;

  return (
    <>
      <Notice text={change.error} onRetry={() => void cart.refetch()} />
      {!!usable.length && (
        <View className="shop-section">
          <View className="shop-row">
            <Text className="shop-subtitle">{cartWords.allowed}</Text>
            <ShopButton variant="plain" onClick={() => setExcluded(all ? usable.map((line) => line.skuId) : [])}>
              {all ? cartWords.undoAll : cartWords.selectAll}
            </ShopButton>
          </View>
          {conflicts.map((group) => (
            <Notice key={group.productId} text={cartWords.productLimit(group.title, group.count, group.limit)} />
          ))}
          {usable.map(renderLine)}
        </View>
      )}
      {!!blocked.length && (
        <View className="shop-section">
          <Text className="shop-subtitle">{cartWords.blocked}</Text>
          {blocked.map(renderLine)}
          {/* 旧声明可能提前失效。只为服务端已遮蔽的专区行提供重申，不把普通库存不足解释成撤权。 */}
          {shop.privateEnabled && blocked.some((line) => line.department === 'PRIVATE' && (!pass || !line.productId)) &&
            <AgePanel onDismiss={() => switchSection('home')} />}
        </View>
      )}
      {tooMany && <Notice text={cartWords.overLimit} />}
      <ActionBar tab>
        <View>
          <Text>{cartWords.summary} </Text>
          <Text className="shop-price">{formatPrice(cents)}</Text>
          <Text className="shop-note">{feedback.count(count)} · {cartWords.shipping}</Text>
          {overLimit && <Text className="cart-entry__blocked">{cartWords.adjust}</Text>}
        </View>
        <ShopButton disabled={!count || tooMany || overLimit || change.busy} onClick={() => openCheckout({ items, fromCart: true })}>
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
