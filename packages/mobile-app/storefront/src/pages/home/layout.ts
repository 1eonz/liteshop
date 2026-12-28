/** 只解读本店已发布的快照。组件与版本由共享包校验，旧店和未知布局继续展示内置首页。 */
import type { StoreHome } from '@liteshop/shared-types';
import { migrateLayout } from '@liteshop/shared-types/layout';

/** 公开快照必须有独立的页面号和修订号，不能把只含间距的草稿当成买家首页。 */
export function publishedHome(home: StoreHome | null | undefined): StoreHome | null {
  if (!home || !Number.isSafeInteger(home.pageId) || home.pageId < 1
    || !Number.isSafeInteger(home.revision) || home.revision < 1) return null;
  const components = migrateLayout(home.components);
  if (!components?.some((block) => block.type !== 'SPACER')) return null;
  return { pageId: home.pageId, revision: home.revision, components };
}

/** 轮播手切和定时切换使用同一首尾规则。共享校验确保至少两张，避免空数组取余。 */
export function adjacentSlide(index: number, count: number, step: 1 | -1) {
  return (index + count + step) % count;
}
