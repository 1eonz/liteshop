/**
 * 商城装修编辑与预览共用的 JSON 迁移入口。只接受当前包能解释的字段，
 * 不访问网络、商家会话或买家资料。布局文件中的预设不会直接执行任何动作。
 */

/** 每类区块使用封闭字段集合，要求字段都在对象本身，避免漏项与意外扩展被误认为可渲染。 */
function hasFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length
    && fields.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

/** 仅深拷贝随包素材键和站内动作，拒绝额外的跳转参数或文本。 */
function readBanner(value) {
  if (!hasFields(value, ['art', 'target'])) return null;
  const { art, target } = value;
  if (!['RITUAL', 'CARE', 'HEALTH'].includes(art)) return null;
  if (!['DAILY', 'CATALOG', 'GUIDE'].includes(target)) return null;
  return { art, target };
}

/** 轮播至少两帧。按顺序逐项读取，不能跳过稀疏数组的空位或丢弃非法帧。 */
function readSlides(slides) {
  if (!Array.isArray(slides) || slides.length < 2 || slides.length > 5) return null;
  const result = [];
  for (const value of slides) {
    const banner = readBanner(value);
    if (!banner) return null;
    result.push(banner);
  }
  return result;
}

/**
 * 校验并迁移单块。当前只支持组件版本 1，后续升级需保留旧版读取分支再向前转换。
 * @param {unknown} value 来自草稿或布局文件的单个 JSON 区块。
 * @returns {import('./layout.js').StoreBlock | null} 可渲染副本，未知版本、非法值或额外字段返回 null。
 */
export function migrateComponent(value) {
  if (!value || typeof value !== 'object' || value.version !== 1) return null;
  const { id, type, version, preset } = value;
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return null;
  if (preset !== 'PLAIN' && preset !== 'TINT') return null;
  const base = { id, type, version, preset };
  const keys = Object.keys(base);
  switch (type) {
    case 'SEARCH':
      if (!hasFields(value, [...keys, 'hint']) || !['PRODUCT', 'KEYWORD'].includes(value.hint)) return null;
      return { ...base, hint: value.hint };
    case 'CAROUSEL': {
      // 自动播放周期按毫秒传递，使用布局预设提供的固定档位。
      if (!hasFields(value, [...keys, 'slides', 'intervalMs'])) return null;
      if (![3000, 5000, 8000].includes(value.intervalMs)) return null;
      const slides = readSlides(value.slides);
      return slides ? { ...base, slides, intervalMs: value.intervalMs } : null;
    }
    case 'PRODUCT_GRID': {
      if (!hasFields(value, [...keys, 'source', 'count', 'columns'])) return null;
      const { source, count, columns } = value;
      if (!['FEATURED', 'DAILY'].includes(source)) return null;
      if (![2, 4, 6, 8].includes(count) || ![1, 2].includes(columns)) return null;
      return { ...base, source, count, columns };
    }
    case 'IMAGE_AD': {
      if (!hasFields(value, [...keys, 'banner'])) return null;
      const banner = readBanner(value.banner);
      return banner ? { ...base, banner } : null;
    }
    case 'SPACER':
      if (!hasFields(value, [...keys, 'size']) || !['SMALL', 'MEDIUM', 'LARGE'].includes(value.size)) return null;
      return { ...base, size: value.size };
    default:
      return null;
  }
}

/**
 * 迁移整页。只要一个区块不兼容就交给宿主恢复，禁止把删减过的布局写回草稿。
 * @param {unknown} value 顺序排列的 JSON 区块数组，最多 20 项。
 * @returns {import('./layout.js').StoreLayout | null} 合法草稿的副本或 null。空白布局仍可继续编辑。
 */
export function migrateLayout(value) {
  if (!Array.isArray(value) || value.length > 20) return null;
  const result = [];
  const ids = new Set();
  let searches = 0;
  let grids = 0;
  for (const item of value) {
    const block = migrateComponent(item);
    if (!block || ids.has(block.id)) return null;
    ids.add(block.id);
    // 同一页只保留一个检索入口，限制独立取数的商品网格数量。
    if (block.type === 'SEARCH') searches += 1;
    if (block.type === 'PRODUCT_GRID') grids += 1;
    if (searches > 1 || grids > 3) return null;
    result.push(block);
  }
  return result;
}
