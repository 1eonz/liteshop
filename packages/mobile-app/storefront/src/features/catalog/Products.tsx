/** 首页与分类页共用商品检索。可见性在服务器分页前裁剪，前端只展示当前有效身份返回的页面。 */
import { useEffect, useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import { useQuery } from '@tanstack/react-query';
import type { Department, ProductSummary, ShopResponse } from '@liteshop/shared-types';
import { useBuyer } from '../../store/session';
import { usePageReadable } from '../../hooks/usePageActive';
import { openScene } from '../../navigation';
import { catalogService } from '../../services/catalog';
import { errorText } from '../../api/protocol';
import { formatPrice } from '../../utils/display';
import { catalogWords } from '../../words/catalog';
import ShopButton from '../../components/ShopButton';
import Pagination from '../../components/Pagination';
import { Notice, Waiting } from '../../components/Feedback';
import { productArt } from './artwork';
import { availableDepartments } from './model';
import CategoryFilter from './CategoryFilter';
import './catalog.css';

/** 每个商品卡只持有公开摘要，点击后重新发起详情授权与规格查询。 */
interface ProductTileProps {
  product: ProductSummary;
}

/** 价格显示服务端最低价。不可购买的合规商品仍可查看说明和药学咨询。 */
function ProductTile({ product }: ProductTileProps) {
  const art = productArt(product);
  return (
    <ShopButton variant="plain" className="product-tile" onClick={() => openScene('product', product.id)}>
      {art && <Image className="product-tile__image" src={art} mode="aspectFill" aria-hidden />}
      <Text className="product-tile__name">{product.title}</Text>
      <Text className="shop-note">{product.subtitle}</Text>
      <View className="product-tile__meta">
        <Text className="product-tile__price">{formatPrice(product.priceCents)}</Text>
        <Text className="product-tile__suffix">{product.available ? catalogWords.from : catalogWords.unavailable}</Text>
      </View>
    </ShopButton>
  );
}

/** 由调用页提供搜索词与当前分类。首屏只展示前四件，搜索和完整分类页支持翻页。 */
interface ProductsProps {
  /** 两个 tab 即使检索条件相同，也应独立刷新和保留当前分页。 */
  tab: 'home' | 'catalog';
  shop: ShopResponse;
  search: string;
  department?: Department;
  featured?: boolean;
}

/** 防抖期间不展示上一关键词的结果。分类及授权切换后清除旧分页。 */
export default function Products({ tab, shop, search, department, featured }: ProductsProps) {
  const { scope, pass } = useBuyer();
  const active = usePageReadable();
  const [page, setPage] = useState(1);
  const [categoryId, setCategory] = useState<string>();
  const [term, setTerm] = useState('');
  const text = search.trim();
  const allowed = !department || (availableDepartments(shop).includes(department)
    && (department !== 'PRIVATE' || Boolean(pass)));
  useEffect(() => {
    setPage(1);
    const timer = setTimeout(() => setTerm(text), 240);
    return () => clearTimeout(timer);
  }, [text, department, scope]);

  const size = featured ? 4 : 12;
  const results = useQuery({
    queryKey: ['buyer', scope, 'products', tab, department, categoryId, term, page, size],
    queryFn: ({ signal }) => catalogService.list({ q: term, department, categoryId, page, size }, signal),
    enabled: active && allowed && term === text,
  });
  /** 切换展示分组只复位页码。原检索词继续在本类目内起效。 */
  function changeCategory(id?: string) {
    setCategory(id);
    setPage(1);
  }

  // 门店可能停用原分组。移除过期标识后重读当前类目，任何时候都不缓存旧分组名称。
  useEffect(() => {
    if (!categoryId || !results.isSuccess) return;
    if (!results.data.categories?.some((item) => item.id === categoryId)) changeCategory();
  }, [categoryId, results.data, results.isSuccess]);
  if (!allowed) return <Notice text={catalogWords.closed} />;
  if (term !== text || results.isPending) return <Waiting />;
  if (results.isError) return (
    <>
      <Notice text={errorText(results.error)} onRetry={() => void results.refetch()} />
      {categoryId && <ShopButton variant="plain" onClick={() => changeCategory()}>{catalogWords.allGroups}</ShopButton>}
    </>
  );
  const { list, total, missingArtwork } = results.data;
  return (
    <View>
      {tab === 'catalog' && department && (
        <CategoryFilter categories={results.data.categories ?? []} selected={categoryId} onChange={changeCategory} />
      )}
      {missingArtwork && <Notice text={catalogWords.artworkPending} onRetry={() => void results.refetch()} />}
      {!list.length && !missingArtwork && (
        <View className="shop-empty">
          <Text className="shop-title">{catalogWords.none}</Text>
          <Text className="shop-note">{catalogWords.noneHint}</Text>
        </View>
      )}
      <View className="product-grid">
        {list.map((item) => <ProductTile key={item.id} product={item} />)}
      </View>
      {!featured && <Pagination page={page} total={total} size={size} onChange={setPage} />}
    </View>
  );
}
