/** 只参与类型检查，验证编辑器可以从同一子路径读取布局类型和校验函数。 */
import { migrateComponent, migrateLayout, type StoreBlock, type StoreBanner, type StoreLayout } from '@liteshop/shared-types/layout';

// 导入的布局属于未知数据，调用方要处理无效配置。
declare const input: unknown;
const checked: StoreLayout | null = migrateLayout(input);
const block: StoreBlock | null = migrateComponent(input);
const banner: StoreBanner = { art: 'CARE', target: 'DAILY' };
const ad: StoreBlock = { type: 'IMAGE_AD', id: 1, preset: 'TINT', version: 1, banner };
// @ts-expect-error 图片不能配置外链。
const link: StoreBanner = { art: 'CARE', target: 'https://example.invalid' };
// @ts-expect-error 商品网格不能选择私密商品作为独立数据源。
const restricted: StoreBlock = { type: 'PRODUCT_GRID', source: 'PRIVATE', columns: 1, count: 2, id: 1, preset: 'TINT', version: 1 };
