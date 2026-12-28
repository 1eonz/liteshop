/** 商城装修编辑与布局文件共用的客户端结构。只描述预览配置，无网络请求或发布语义。 */

/** 广告和轮播帧。图片使用随包素材，动作只描述可预览的站内目的地。 */
export interface StoreBanner {
  /** 主题静物、日用护理或健康服务图片。 */
  art: 'RITUAL' | 'CARE' | 'HEALTH';
  /** 日常护理、全部分类或购物服务。 */
  target: 'DAILY' | 'CATALOG' | 'GUIDE';
}

/** 画布中的一个独立区块。按 type 区分属性，样式只允许内置预设。 */
export type StoreBlock = {
  /** 页内唯一正整数，最大 2147483647。复制组件时重新分配。 */
  id: number;
  /** 布局文件内的组件格式版本。 */
  version: 1;
  /** 朴素或浅色背景。 */
  preset: 'PLAIN' | 'TINT';
} & (
  /** 搜索占位文案由宿主从语言包选择。 */
  | { type: 'SEARCH'; hint: 'PRODUCT' | 'KEYWORD' }
  /** 两至五张素材，轮播间隔单位为毫秒。 */
  | { type: 'CAROUSEL'; slides: StoreBanner[]; intervalMs: 3000 | 5000 | 8000 }
  /** 商品网格预览的来源、商品数量和每行列数。 */
  | { type: 'PRODUCT_GRID'; source: 'FEATURED' | 'DAILY'; count: 2 | 4 | 6 | 8; columns: 1 | 2 }
  /** 单张图片广告只允许一个站内动作。 */
  | { type: 'IMAGE_AD'; banner: StoreBanner }
  /** 占位高度由各端根据主题档位决定。 */
  | { type: 'SPACER'; size: 'SMALL' | 'MEDIUM' | 'LARGE' }
);

/** 按画布顺序排列的区块，最多 20 个，至多一个搜索框和三个商品网格。 */
export type StoreLayout = StoreBlock[];

/** 将布局文件的区块迁至当前可预览版本。返回独立副本，版本或配置无效时返回 null。 */
export function migrateComponent(value: unknown): StoreBlock | null;

/** 逐块校验并检查整页数量与编号。空草稿返回空数组，任一区块不兼容时整页返回 null。 */
export function migrateLayout(value: unknown): StoreLayout | null;
