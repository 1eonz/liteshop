/** 运营台保存与移动端回退的消费示例，只由 TypeScript 编译，覆盖独立 ESM 子路径及旧端响应。 */
import type { ApiClient, ApiData, StoreLayout as ApiLayout } from '@liteshop/shared-types';
import { migrateComponent, migrateLayout, type StoreBanner, type StoreBlock, type StoreLayout } from '@liteshop/shared-types/layout';

// 草稿需要通过同一份类型与运行时校验才能保存。空数组允许作为未完成的草稿。
declare const api: ApiClient;
declare const input: unknown;
declare const requestId: string;
const block: StoreBlock | null = migrateComponent(input);
const layout: StoreLayout | null = migrateLayout(input);
// 编辑器原有子路径与根入口类型必须可双向赋值，避免替换生成类型后破坏现有导入。
const banner: StoreBanner = { art: 'CARE', target: 'DAILY' };
const ad: StoreBlock = { type: 'IMAGE_AD', id: 1, preset: 'TINT', version: 1, banner };
const compatible: ApiLayout = [ad];
const preview: StoreLayout = compatible;
// @ts-expect-error 图片不能配置外链。
const link: StoreBanner = { art: 'CARE', target: 'https://example.invalid' };
if (layout) {
  api('updateStorePages', {
    header: { 'X-Request-Id': requestId },
    body: { action: 'CREATE', name: '通用首页', revision: 1, components: layout },
  });
}
// @ts-expect-error 保存动作必须附带防重请求标识。
api('updateStorePages', { body: { action: 'WITHDRAW', revision: 2 } });
// @ts-expect-error 商品网格不能选择私密商品作为独立数据源。
const restricted: StoreBlock = { type: 'PRODUCT_GRID', source: 'PRIVATE', columns: 1, count: 2, id: 1, preset: 'TINT', version: 1 };

// 买家只能读当前快照，旧响应省略 home 仍可按固定首页处理。
declare const oldShop: Omit<ApiData<'getShop'>, 'home'>;
const shop: ApiData<'getShop'> = oldShop;
const published = migrateLayout(shop.home?.components);
// 新旧首页均可读。上传图仅由服务端装配，页面配置不能自行提供图片内容或外链。
const oldPage: NonNullable<typeof shop.home> = { pageId: 1, revision: 1, components: preview };
const imageKey = 'img_' + 'a'.repeat(32);
const advertisement: StoreBlock = { id: 2, type: 'ARTWORK_AD', preset: 'TINT', version: 1, imageKey, target: 'GUIDE' };
const currentPage: NonNullable<typeof shop.home> = {
  ...oldPage, components: [ad, advertisement], artworks: [{ department: 'DAILY', imageKey, imageData: 'sample' }],
};
// @ts-expect-error 图片内容不能回写页面布局。
const mixed: StoreBlock = { ...advertisement, imageData: 'sample' };
// @ts-expect-error 首页快照不应暴露后台草稿名称。
const privateName = shop.home?.name;
