/** 分类页复用首页检索和分页。专区未声明时只提供确认或离开，不挂载受限列表。 */
import { useState } from 'react';
import { View } from '@tarojs/components';
import type { ShopResponse } from '@liteshop/shared-types';
import ShopButton from '../../components/ShopButton';
import SearchField from '../../components/SearchField';
import StoreScreen from '../../features/store/StoreScreen';
import StoreDisclosure from '../../features/store/StoreDisclosure';
import { AgePanel } from '../../features/store/Access';
import { availableDepartments } from '../../features/catalog/model';
import Products from '../../features/catalog/Products';
import { useBuyer } from '../../store/session';
import { catalogWords } from '../../words/catalog';
import { feedback } from '../../words/feedback';
import './index.css';

/** 当前店铺决定可用分类，页面只维护临时搜索词。 */
interface CatalogContentProps {
  shop: ShopResponse;
}

/** 首页分类跳转和本页筛选共享选中分类，重选时清空检索词。 */
function CatalogContent({ shop }: CatalogContentProps) {
  const { department, pass } = useBuyer();
  const [query, setQuery] = useState('');
  const departments = availableDepartments(shop);
  const gated = department === 'PRIVATE' && shop.privateEnabled && !pass;
  return (
    <View className="catalog-browser">
      {!gated && <SearchField value={query} onChange={setQuery} placeholder={catalogWords.search} />}
      {!gated && <StoreDisclosure shop={shop} expanded={department === 'OTC'} />}
      <View className="catalog-layout">
        <View className="catalog-tabs">
          {[undefined, ...departments].map((item) => (
            <ShopButton
              key={item ?? 'all'}
              variant={department === item ? 'soft' : 'plain'}
              pressed={department === item}
              className="catalog-tabs__item"
              onClick={() => {
                setQuery('');
                useBuyer.setState({ department: item });
              }}
            >
              {item ? catalogWords.department[item] : feedback.all}
            </ShopButton>
          ))}
        </View>
        {/* 侧栏仅列可进入的类目。声明未通过时右侧只放条件说明，不创建商品列表或数量查询。 */}
        <View className="catalog-layout__content">
          {gated ? <AgePanel onDismiss={() => useBuyer.setState({ department: undefined })} /> : (
            <Products tab="catalog" shop={shop} search={query} onClearSearch={() => setQuery('')} department={department} />
          )}
        </View>
      </View>
    </View>
  );
}

/** 门店版本或授权失效后由统一页面端清除旧内容。 */
export default function StorefrontCatalog() {
  // 从首页切换类目时分类 tab 可能仍在页面栈中，必须连同上个类目的检索词、展示分组和页码一起清空。
  const department = useBuyer((state) => state.department);
  return <StoreScreen tab="catalog">{(shop) => <CatalogContent key={department ?? 'all'} shop={shop} />}</StoreScreen>;
}
