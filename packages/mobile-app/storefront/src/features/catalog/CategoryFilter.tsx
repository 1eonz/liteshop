/** 只在当前监管类目下显示门店已启用的分组，名称只取本次获准的目录响应。 */
import { View } from '@tarojs/components';
import type { CategoryResponse } from '@liteshop/shared-types';
import ShopButton from '../../components/ShopButton';
import { catalogWords } from '../../words/catalog';

/** 选中分组由父级请求状态控制，全部分组对应不带 categoryId 的查询。 */
interface CategoryFilterProps {
  categories: CategoryResponse[];
  selected?: string;
  onChange: (id?: string) => void;
}

/** 使用按钮的按下状态表达选中项，长名称和多行分组可以在窄屏换行。 */
export default function CategoryFilter({ categories, selected, onChange }: CategoryFilterProps) {
  if (!categories.length && !selected) return null;
  return (
    <View className="catalog-filters">
      {[undefined, ...categories].map((category) => {
        const active = selected === category?.id;
        return (
          <ShopButton
            key={category?.id ?? 'all'}
            variant={active ? 'soft' : 'plain'}
            pressed={active}
            className="catalog-filters__item"
            onClick={() => onChange(category?.id)}
          >
            {category?.name ?? catalogWords.allGroups}
          </ShopButton>
        );
      })}
    </View>
  );
}
