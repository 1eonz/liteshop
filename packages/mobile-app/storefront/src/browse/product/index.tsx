/** 详情分包按商品引用重新鉴权。不可见、停售与缺货分开处理，不沿用首页商品快照。 */
import { useEffect, useState } from 'react';
import { useRouter } from '@tarojs/taro';
import { Text, View } from '@tarojs/components';
import { useQuery } from '@tanstack/react-query';
import type { ProductResponse, ShopResponse } from '@liteshop/shared-types';
import StoreScreen from '../../features/store/StoreScreen';
import { AgePanel } from '../../features/store/Access';
import StoreDisclosure from '../../features/store/StoreDisclosure';
import { productArt } from '../../features/catalog/artwork';
import CatalogImage from '../../features/catalog/CatalogImage';
import { currentSku } from '../../features/catalog/model';
import { catalogService } from '../../services/catalog';
import { useBuyer } from '../../store/session';
import { usePageReadable } from '../../hooks/usePageActive';
import { errorText, StoreError } from '../../api/protocol';
import { Notice, Waiting } from '../../components/Feedback';
import { catalogWords } from '../../words/catalog';
import { storeWords } from '../../words/store';
import { formatPrice } from '../../utils/display';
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

/** 规格价格与商品说明共用本次获准展示的同一份商品，禁止从路由读取名称或价格。 */
interface ItemInformationProps {
  product: ProductResponse;
}

/** 正式 H5 公开列出每款的规格、价格和库存，不挂载购买抽屉或数量操作，也不采集登录信息。 */
function PublicSpecifications({ product }: ItemInformationProps) {
  return (
    <View className="shop-section shop-stack">
      <Text className="shop-subtitle">{catalogWords.prices}</Text>
      {product.skus.map((sku) => (
        <View key={sku.id}>
          <View className="shop-row">
            <Text>{sku.label}</Text>
            <Text className="shop-price">{formatPrice(sku.priceCents)}</Text>
          </View>
          <Text className="shop-note">
            {sku.availableStock ? catalogWords.publicStock(sku.availableStock, product.maxPerOrder) : catalogWords.stockEmpty}
          </Text>
        </View>
      ))}
      {!product.available && <Notice text={catalogWords.unavailable} />}
      <Text className="shop-note">{storeWords.publicNotice}</Text>
    </View>
  );
}

/** 三类商品都展示使用和退换提示，药品额外完整展示审核资料，不拦截长说明。 */
function ItemInformation({ product }: ItemInformationProps) {
  const otc = product.department === 'OTC';
  return (
    <View className="shop-section product-detail__info">
      {product.warning && <Notice text={product.warning} />}
      <Text className="shop-subtitle">{catalogWords.details}</Text>
      <Text className="product-detail__description">{product.description}</Text>
      {otc && (
        <>
          <Text className="product-detail__description">{catalogWords.approvalNo} · {product.approvalNo}</Text>
          <Text className="product-detail__description">{catalogWords.manufacturer} · {product.manufacturer}</Text>
          <Text className="shop-subtitle">{catalogWords.instructions}</Text>
          <Text className="product-detail__description">{product.instructions}</Text>
        </>
      )}
      <Text className="shop-subtitle">{catalogWords.returns}</Text>
      <Text className="product-detail__description">{product.returnPolicy}</Text>
    </View>
  );
}

/** 规格与数量保留在当前访问范围内，登录后刷新商品仍保留同一规格，退出专区则清除。 */
function Detail({ shop, id }: DetailProps) {
  const { scope, pass, session } = useBuyer();
  const active = usePageReadable();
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
  const sku = item.isSuccess ? currentSku(item.data.skus, selected) : undefined;
  useEffect(() => {
    // 首次展示即固定默认规格。批次召回或授权后重读时，不能把未主动点过的默认款换成其他价位。
    if (!__PUBLIC_BROWSE_ONLY__ && !selected && sku) setSelected(sku.id);
  }, [selected, sku]);
  const unavailable = __PUBLIC_BROWSE_ONLY__ ? catalogWords.notPublic : catalogWords.refreshProduct;
  if (!id) return <Notice text={unavailable} />;
  if (item.isPending) return <Waiting />;
  if (item.isError) {
    const hidden = item.error instanceof StoreError && item.error.status === 404;
    return (
      <>
        <Notice text={hidden ? unavailable : errorText(item.error)} onRetry={() => void item.refetch()} />
        {/* 本地时钟可能落后，旧声明未到期也可能已经无法查看原专区商品。404 不能推断具体原因。 */}
        {!__PUBLIC_BROWSE_ONLY__ && hidden && shop.privateEnabled && (!pass || item.data?.department === 'PRIVATE')
          && <AgePanel onDismiss={() => switchSection('home')} />}
      </>
    );
  }
  const product = item.data;
  if (!sku) {
    return (
      <Notice text={unavailable} onRetry={() => {
        // 原规格从目录移除后仅在买家主动重新加载时建立新选择，数量从一件重新确认。
        setSelected('');
        setQuantity(1);
        void item.refetch();
      }} />
    );
  }
  const art = productArt(product);
  const information = (
    <>
      <ItemInformation product={product} />
      <StoreDisclosure shop={shop} expanded={product.department === 'OTC'} />
    </>
  );
  return (
    <>
      {art && <CatalogImage className="product-detail__hero" src={art} />}
      <View className="product-detail__title">
        <View className="shop-row">
          {/* 公开浏览只报最低价，购买渠道显示当前所选规格的实时单价。 */}
          <Text className="shop-price">
            {formatPrice(__PUBLIC_BROWSE_ONLY__ ? product.priceCents : sku.priceCents)}
            {__PUBLIC_BROWSE_ONLY__ && <Text className="product-detail__from">{catalogWords.from}</Text>}
          </Text>
          <Text className="shop-pill">{catalogWords.department[product.department]}</Text>
        </View>
        <Text className="shop-title">{product.title}</Text>
        <Text className="shop-note">{product.subtitle}</Text>
      </View>
      {__PUBLIC_BROWSE_ONLY__ ? (
        <>
          <PublicSpecifications product={product} />
          {information}
        </>
      ) : (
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
          {information}
        </PurchaseOptions>
      )}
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
