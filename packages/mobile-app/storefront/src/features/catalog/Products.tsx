/** 首页与分类页共用商品检索。可见性在服务器分页前裁剪，前端只展示当前有效身份返回的页面。 */
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from '@tarojs/components';
import { useQuery } from '@tanstack/react-query';
import type { Department, ProductSummary, ProductsResponse, ShopResponse, StoreBlock } from '@liteshop/shared-types';
import { useBuyer } from '../../store/session';
import { usePageReadable } from '../../hooks/usePageActive';
import { openScene } from '../../navigation';
import { catalogService } from '../../services/catalog';
import { errorText } from '../../api/protocol';
import { formatPrice } from '../../utils/display';
import { catalogWords } from '../../words/catalog';
import ShopButton from '../../components/ShopButton';
import EmptyState from '../../components/EmptyState';
import Pagination from '../../components/Pagination';
import { Notice, Waiting } from '../../components/Feedback';
import { productArt } from './artwork';
import { availableDepartments, catalogBatch, catalogRecovery } from './model';
import CategoryFilter from './CategoryFilter';
import CatalogImage from './CatalogImage';
import './catalog.css';

/** 每个商品卡只持有公开摘要，点击后重新发起详情授权与规格查询。 */
interface ProductTileProps {
  product: ProductSummary;
}

/** 价格显示服务端最低价。不可购买的合规商品仍可查看说明和药学咨询。 */
function ProductTile({ product }: ProductTileProps) {
  // 长价签改用正文字号并单独成行，避免货币符号和小数位被可售提示挤开。
  const price = formatPrice(product.priceCents);
  const priceClass = price.length > 8 ? 'product-tile__price product-tile__price--long' : 'product-tile__price';
  const art = productArt(product);
  return (
    <ShopButton variant="plain" className="product-tile" onClick={() => openScene('product', product.id)}>
      {art && <CatalogImage className="product-tile__image" src={art} lazy />}
      <Text className="product-tile__name">{product.title}</Text>
      <Text className="shop-note product-tile__description">{product.subtitle}</Text>
      <View className="product-tile__meta">
        <Text className={priceClass}>{price}</Text>
        <Text className="product-tile__suffix">{product.available ? catalogWords.from : catalogWords.unavailable}</Text>
      </View>
    </ShopButton>
  );
}

/** 由调用页提供搜索词与当前分类。固定首页展示前四件，搜索和完整分类页支持翻页。 */
interface ProductsProps {
  /** 两个 tab 即使检索条件相同，也应独立刷新和保留当前分页。 */
  tab: 'home' | 'catalog';
  shop: ShopResponse;
  search: string;
  /** 父页面持有输入原文。纯陈列网格不带搜索词，不提供清空操作。 */
  onClearSearch?: () => void;
  department?: Department;
  featured?: boolean;
  /** 已通过布局校验的首页商品块。数量进入查询键，列数只影响排版。 */
  grid?: Extract<StoreBlock, { type: 'PRODUCT_GRID' | 'PRODUCT_ROW' }>;
}

/** 防抖期间不展示上一关键词的结果。分类及授权切换后清除旧分页。 */
export default function Products({ tab, shop, search, onClearSearch, department, featured, grid }: ProductsProps) {
  const { scope, pass } = useBuyer();
  const active = usePageReadable();
  const [requestedPage, setPage] = useState(1);
  const [categoryId, setCategory] = useState<string>();
  const [term, setTerm] = useState('');
  const text = search.trim();
  const allowed = !department || (availableDepartments(shop).includes(department)
    && (department !== 'PRIVATE' || Boolean(pass)));
  useEffect(() => {
    setPage(1);
    // 清空无需等待连续输入防抖。先撤销上一次定时器，避免旧关键词稍后重新触发查询。
    if (!text) {
      setTerm('');
      return;
    }
    const timer = setTimeout(() => setTerm(text), 240);
    return () => clearTimeout(timer);
  }, [text, department, scope]);

  // 只订阅可见的一页，自动复核和下拉刷新均不唤醒之前浏览过的分页。
  const { page, size, paginated } = catalogBatch(requestedPage, featured, grid?.count);
  const results = useQuery({
    queryKey: ['buyer', scope, 'products', tab, department, categoryId, term, page, size],
    // 获取这次读取自身的成功数据。门店、身份、声明、筛选或分页发生变化时，查询键也随之变化。
    queryFn: ({ signal, client, queryKey }) => {
      const previous = client.getQueryData<ProductsResponse>(queryKey);
      return catalogService.list({ q: term, department, categoryId, page, size }, signal, previous);
    },
    enabled: active && allowed && term === text,
  });
  /** 切换展示分组只复位页码。原检索词继续在本类目内起效。 */
  function changeCategory(id?: string) {
    setCategory(id);
    setPage(1);
  }

  /** 重试仅复用本页读取。即使同一帧连续点击，也不会取消已发请求后再下载一份图片。 */
  function retryBatch() {
    if (!active || !allowed || text !== term || scope !== useBuyer.getState().scope) return;
    void results.refetch({ cancelRefetch: false });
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
      <Notice text={errorText(results.error)} onRetry={retryBatch} retrying={results.isFetching} />
      {page > 1 && <ShopButton variant="plain" onClick={() => setPage(1)}>{catalogWords.firstPage}</ShopButton>}
      {categoryId && <ShopButton variant="plain" onClick={() => changeCategory()}>{catalogWords.allGroups}</ShopButton>}
    </>
  );
  const { list, total, missingArtwork } = results.data;
  // 仅在完整列表或搜索里展示本次响应的商品总数。精选与横滑只读一批，不能误称它们是全店数量。
  const heading = department ? catalogWords.department[department] : catalogWords.all;
  const tiles = list.map((item) => <ProductTile key={item.id} product={item} />);
  const single = grid?.type === 'PRODUCT_GRID' && grid.columns === 1;
  const recovery = !list.length && !missingArtwork ? catalogRecovery({
    page, hasSearch: Boolean(term), hasGroup: Boolean(categoryId), hasDepartment: Boolean(department),
  }) : undefined;

  /** 仅读取本次门店、授权和监管类目下的商品，恢复筛选不登录、不申请声明、不切换门店。 */
  function recoverCatalog() {
    if (!active || !recovery || scope !== useBuyer.getState().scope) return;
    if (recovery.action === 'clear') {
      setPage(1);
      onClearSearch?.();
    } else if (recovery.action === 'groups') {
      changeCategory();
    } else if (recovery.action === 'first') {
      setPage(1);
    } else {
      retryBatch();
    }
  }
  return (
    <View>
      {paginated && !missingArtwork && !!list.length && (
        <View className="catalog-summary">
          <Text className="shop-subtitle">{term ? catalogWords.results : heading}</Text>
          <Text className="catalog-summary__count">{catalogWords.total(total)}</Text>
        </View>
      )}
      {tab === 'catalog' && department && (
        <CategoryFilter categories={results.data.categories ?? []} selected={categoryId} onChange={changeCategory} />
      )}
      {missingArtwork && <Notice text={catalogWords.artworkPending} onRetry={retryBatch} retrying={results.isFetching} />}
      {recovery && (
        <EmptyState
          title={recovery.title}
          description={recovery.description}
          actionLabel={recovery.label}
          onAction={recoverCatalog}
          loading={recovery.action === 'reload' && results.isFetching}
        />
      )}
      {/* 横滑和网格共用相同商品卡与读取。内层不折行，外层保留原生横向滚动与页面纵向手势。 */}
      {grid?.type === 'PRODUCT_ROW' ? (
        <ScrollView scrollX className="product-rail">
          <View className="product-grid product-grid--row">{tiles}</View>
        </ScrollView>
      ) : (
        <View className={single ? 'product-grid product-grid--single' : 'product-grid'}>{tiles}</View>
      )}
      {/* 门店下架导致末页消失时只提供空态的「返回第一页」，避免出现 3 / 1 等过期页码。 */}
      {paginated && !recovery && <Pagination page={page} total={total} size={size} onChange={setPage} />}
    </View>
  );
}
