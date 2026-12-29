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

// 两类广告共用站内动作白名单，不以图片来源决定用户有权访问的页面。
const TARGETS = ['DAILY', 'CATALOG', 'GUIDE'];

/** 仅深拷贝随包素材键和站内动作，拒绝额外的跳转参数或文本。 */
function readBanner(value) {
  if (!hasFields(value, ['art', 'target'])) return null;
  const { art, target } = value;
  if (!['RITUAL', 'CARE', 'HEALTH'].includes(art)) return null;
  if (!TARGETS.includes(target)) return null;
  return { art, target };
}

/** 公告和排版文字均只接受纯文本。先排除控制符，再裁掉首尾空白，按 Unicode 码点与服务端对齐。 */
function readText(value, limit) {
  if (typeof value !== 'string' || /[<>\x00-\x1f\x7f-\x9f]/.test(value)) return null;
  const text = value.trim();
  if (!text || text.length > limit * 2 || Array.from(text).length > limit) return null;
  // 文案不承载跳转。除常见协议外也拦截省略协议的链接，防止导入后引导用户到外站。
  if (/\/\/|www\.|(?:https?|javascript|data|mailto|tel|ftp):|[a-z0-9-]+\.[a-z]{2,}\b/i.test(text)) return null;
  return text;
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
    case 'PRODUCT_GRID':
    case 'PRODUCT_ROW': {
      const fields = [...keys, 'source', 'count'];
      if (type === 'PRODUCT_GRID') fields.push('columns');
      if (!hasFields(value, fields)) return null;
      const { source, count, columns } = value;
      if (!['FEATURED', 'DAILY'].includes(source)) return null;
      if (![2, 4, 6, 8].includes(count)) return null;
      if (type === 'PRODUCT_ROW') return { ...base, source, count };
      if (![1, 2].includes(columns)) return null;
      return { ...base, source, count, columns };
    }
    case 'CATEGORY_NAV':
      if (!hasFields(value, [...keys, 'columns']) || ![2, 4].includes(value.columns)) return null;
      return { ...base, columns: value.columns };
    case 'COUPONS':
      // 权益由门店实时查询，配置里不允许保存具体券码或会员资料。
      return hasFields(value, keys) ? base : null;
    case 'NOTICE': {
      if (!hasFields(value, [...keys, 'text'])) return null;
      const text = readText(value.text, 80);
      return text ? { ...base, text } : null;
    }
    case 'RICH_TEXT': {
      if (!hasFields(value, [...keys, 'text', 'align', 'emphasis'])) return null;
      const { align, emphasis } = value;
      if (!['LEFT', 'CENTER'].includes(align) || typeof emphasis !== 'boolean') return null;
      const text = readText(value.text, 360);
      return text ? { ...base, text, align, emphasis } : null;
    }
    case 'ARTWORK_AD': {
      // 只保存规范键，图片是否属于当前店可用的日用品素材由服务端和渲染端核对。
      if (!hasFields(value, [...keys, 'imageKey', 'target'])) return null;
      const { imageKey, target } = value;
      if (typeof imageKey !== 'string' || !/^img_[a-f0-9]{32}$/.test(imageKey) || !TARGETS.includes(target)) return null;
      return { ...base, imageKey, target };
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
  const uniqueSections = new Set();
  let productLists = 0;
  let artworkAds = 0;
  for (const item of value) {
    const block = migrateComponent(item);
    if (!block || ids.has(block.id)) return null;
    ids.add(block.id);
    // 每种导航或领券入口只能出现一次。横滑和网格共享列表请求上限，上传图另计。
    if (['SEARCH', 'CATEGORY_NAV', 'COUPONS'].includes(block.type)) {
      if (uniqueSections.has(block.type)) return null;
      uniqueSections.add(block.type);
    }
    if (block.type === 'PRODUCT_GRID' || block.type === 'PRODUCT_ROW') productLists += 1;
    if (block.type === 'ARTWORK_AD') artworkAds += 1;
    if (productLists > 3 || artworkAds > 3) return null;
    result.push(block);
  }
  return result;
}
