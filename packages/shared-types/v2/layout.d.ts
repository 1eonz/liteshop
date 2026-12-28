/** 商城装修的公开校验入口。双端只消费契约生成的组件联合及布局类型。 */
import type { StoreBlock, StoreLayout } from './generated/openapi.js';

/** 保留编辑器原有子路径。重导出同一组生成类型，导入文件和接口快照共用字段约束。 */
export type { StoreBanner, StoreBlock, StoreLayout } from './generated/openapi.js';

/** 将接口或编辑器的 JSON 区块迁至当前可渲染版本。返回独立副本，版本或配置无效时返回 null。 */
export function migrateComponent(value: unknown): StoreBlock | null;

/** 逐块校验并检查整页数量与编号。空草稿返回空数组，任一区块不兼容时整页返回 null。 */
export function migrateLayout(value: unknown): StoreLayout | null;
