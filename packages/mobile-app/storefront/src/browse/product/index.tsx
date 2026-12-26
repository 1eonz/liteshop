/** 详情分包按商品引用重新鉴权。不可见、停售与缺货分开处理，不沿用首页商品快照。 */
import { useState } from 'react';
import { useRouter } from '@tarojs/taro';
import { Image, Text, View } from '@tarojs/components';
import { useQuery } from '@tanstack/react-query';
import type { ProductResponse, ShopResponse } from '@liteshop/shared-types';
import StoreScreen from '../../features/store/StoreScreen';
import { AgePanel } from '../../features/store/Access';
import StoreDisclosure from '../../features/store/StoreDisclosure';
import { productArt } from '../../features/catalog/artwork';
import { currentSku } from '../../features/catalog/model';
import { catalogService } from '../../services/catalog';
import { useBuyer } from '../../store/session';
import { usePageActive } from '../../hooks/usePageActive';
import { errorText, StoreError } from '../../api/protocol';
import { Notice, Waiting } from '../../components/Feedback';
import { catalogWords } from '../../words/catalog';
import { switchSection } from '../../navigation';
import { productReference } from '../../routes';
import { DrawerPage } from '../../platform/BottomDrawer';
import PurchaseOptions from './components/PurchaseOptions';
import './index.css';

/** 详情页接收本店公开资料和页面路径内不含明细的商品标识。 */
interface DetailProps {
  shop: ShopResponse;
  id: string;
}

/** 只使用当前详情请求返回的商品资料。 */
interface ItemInformationProps {
  product: ProductResponse;
}

/** 三类商品都展示使用和退换提示，药品额外完整展示审核资料，不拦截长说明。 */
function ItemInformation({ product }: ItemInformationProps) {
  const otc = product.department === 'OTC';
  return (
    <View className="shop-section shop-stack">
      {product.warning && <Notice text={product.warning} />}
      <Text className="shop-subtitle">{catalogWords.details}</Text>
      <Text>{product.description}</Text>
      {otc && (
        <>
          <Text>{catalogWords.approvalNo} · {product.approvalNo}</Text>
          <Text>{catalogWords.manufacturer} · {product.manufacturer}</Text>
          <Text className="shop-subtitle">{catalogWords.instructions}</Text>
          <Text>{product.instructions}</Text>
        </>
      )}
      <Text className="shop-subtitle">{catalogWords.returns}</Text>
      <Text>{product.returnPolicy}</Text>
    </View>
  );
}

/** 规格与数量保留在当前访问范围内，登录后刷新商品仍保留同一规格，退出专区则清除。 */
function Detail({ shop, id }: DetailProps) {
  const { scope, pass, session } = useBuyer();
  const active = usePageActive();
  const [selected, setSelected] = useState('');
  const [quantity, setQuantity] = useState(1);
  const item = useQuery({
    queryKey: ['buyer', scope, 'product', id],
    queryFn: ({ signal }) => catalogService.detail(id, signal),
    enabled: active && Boolean(id),
    // 首次登录时仅以同一访问范围、同一商品的已授权画面保留焦点与滚动，重新核对完成前不能提交。
    // 退登、撤权、换店和声明过期会由 StoreScreen 整体卸载，旧查询观察者不会跨范围保留。
    placeholderData: (previous) => session && previous?.id === id ? previous : undefined,
  });
  if (!id) return <Notice text={catalogWords.refreshProduct} />;
  if (item.isPending) return <Waiting />;
  if (item.isError) {
    const hidden = item.error instanceof StoreError && item.error.status === 404;
    return (
      <>
        <Notice text={hidden ? catalogWords.refreshProduct : errorText(item.error)} onRetry={() => void item.refetch()} />
        {hidden && !pass && shop.privateEnabled && <AgePanel onDismiss={() => switchSection('home')} />}
      </>
    );
  }
  const product = item.data;
  const sku = currentSku(product.skus, selected);
  if (!sku) return <Notice text={catalogWords.refreshProduct} onRetry={() => void item.refetch()} />;
  const art = productArt(product.imageKey);
  return (
    <>
      {art && <Image className="product-detail__hero" src={art} mode="aspectFit" aria-hidden />}
      <View className="product-detail__title">
        <Text className="shop-pill">{catalogWords.department[product.department]}</Text>
        <Text className="shop-title">{product.title}</Text>
        <Text className="shop-note">{product.subtitle}</Text>
      </View>
      <PurchaseOptions
        product={product}
        shop={shop}
        sku={sku}
        verifying={item.isPlaceholderData}
        onSelect={(next) => {
          setSelected(next);
          setQuantity(1);
        }}
        quantity={quantity}
        onQuantity={setQuantity}
      >
        <ItemInformation product={product} />
        <StoreDisclosure shop={shop} expanded={product.department === 'OTC'} />
      </PurchaseOptions>
    </>
  );
}

/** 扫码或深链只有引用，页面恢复后仍通过门店和商品接口检查当前资格。 */
export default function ProductDetailsPage() {
  const { params } = useRouter();
  const id = productReference(params.id, params.scene);
  return (
    <DrawerPage>
      <StoreScreen>{(shop) => <Detail shop={shop} id={id} />}</StoreScreen>
    </DrawerPage>
  );
}
