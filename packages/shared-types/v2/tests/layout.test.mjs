/** 公共子路径以 JSON 快照为输入，验证白名单、页面上限及草稿隔离，运行时不加载编译工具。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { migrateComponent, migrateLayout } from '@liteshop/shared-types/layout';

// 首批五类组件沿用原样本，广告与轮播故意共用原始素材，确保两者迁移后互不影响。
const banner = { art: 'CARE', target: 'DAILY' };
const base = { version: 1, preset: 'PLAIN' };
const search = { ...base, id: 1, type: 'SEARCH', hint: 'PRODUCT' };
const slides = [banner, { art: 'HEALTH', target: 'GUIDE' }, { art: 'RITUAL', target: 'CATALOG' }];
const carousel = { ...base, id: 2, type: 'CAROUSEL', slides, intervalMs: 3000 };
const grid = { ...base, id: 3, type: 'PRODUCT_GRID', source: 'FEATURED', count: 8, columns: 2 };
const ad = { ...base, id: 4, type: 'IMAGE_AD', banner };
const spacer = { ...base, id: 5, type: 'SPACER', size: 'SMALL', preset: 'TINT' };
const page = [search, carousel, grid, ad, spacer];

// 第二批六类配置也必须可单独迁移，避免新页面混合类型时抹掉旧草稿。
const navigation = { ...base, id: 6, type: 'CATEGORY_NAV', columns: 4 };
const row = { ...base, id: 7, type: 'PRODUCT_ROW', source: 'DAILY', count: 6 };
const coupons = { ...base, id: 8, type: 'COUPONS' };
const notice = { ...base, id: 9, type: 'NOTICE', text: '门店公告' };
const richText = { ...base, id: 10, type: 'RICH_TEXT', text: '今日营业', align: 'CENTER', emphasis: true };
const artwork = { ...base, id: 11, type: 'ARTWORK_AD', imageKey: 'img_' + 'a'.repeat(32), target: 'CATALOG' };
const extended = [...page, navigation, row, coupons, notice, richText, artwork];

// 后续编辑草稿时，任何一帧都不能通过引用回写到原快照。
test('五类组件保持原顺序且深层配置独立', () => {
  const next = migrateLayout(page);
  assert.deepEqual(next, page);
  next[1].slides[0].art = 'HEALTH';
  assert.equal(next[3].banner.art, 'CARE');
  assert.equal(banner.art, 'CARE');
  assert.deepEqual(migrateLayout(page), page);
});

// 对每类配置逐个移除必填字段，或混入其他字段。非法区块不能被跳过后继续渲染。
test('缺字段、未知版本、未声明属性与错误编号均使整页不可用', () => {
  const invalid = [null, [], 'SEARCH', true, { ...spacer, type: 'SCRIPT' }];
  for (const block of extended) {
    for (const key of Object.keys(block)) {
      const incomplete = { ...block };
      delete incomplete[key];
      invalid.push(incomplete);
    }
    invalid.push({ ...block, version: 2 }, { ...block, preset: 'CUSTOM' }, { ...block, url: '/other' });
  }
  for (const id of [0, -1, 1.01, '2', true, 2147483648]) invalid.push({ ...grid, id });
  for (const item of invalid) {
    assert.equal(migrateComponent(item), null);
    assert.equal(migrateLayout([item]), null);
  }
  assert.equal(migrateComponent({ ...ad, id: 2147483647 }).id, 2147483647);
});

// 避免素材内嵌自由文案或任意动作。轮播时间单位必须为毫秒，不能截断或擅改帧数。
test('广告、轮播、搜索、商品与空白配置均按白名单读取', () => {
  const invalid = [
    { ...search, hint: '自由文案' }, { ...spacer, size: '90vh' },
    { ...carousel, intervalMs: 3 }, { ...carousel, slides: [banner] },
    { ...carousel, slides: [...slides, ...slides] }, { ...carousel, slides: Array(3) },
    { ...grid, source: 'PRIVATE' }, { ...grid, count: 3 }, { ...grid, columns: '1' },
  ];
  for (const frame of [null, { ...banner, art: 'REMOTE' }, { ...banner, target: 'https://example.invalid' },
    { ...banner, title: '自选文案' }, { art: 'HEALTH' }]) {
    invalid.push({ ...ad, banner: frame }, { ...carousel, slides: [banner, frame] });
  }
  for (const item of invalid) assert.equal(migrateComponent(item), null);
  const valid = { ...carousel, slides: [...slides, banner, banner], intervalMs: 8000 };
  assert.deepEqual(migrateComponent(valid), valid);
});

// 结构校验允许空草稿。能否作为首页发布由发布层额外判断，不能误删全空白的编辑中页面。
test('整页上限为 20 块、一个搜索与三个网格，编号必须唯一', () => {
  assert.deepEqual(migrateLayout([]), []);
  assert.equal(migrateLayout({}), null);
  assert.equal(migrateLayout(Array(1)), null);
  const full = Array.from({ length: 20 }, (_, i) => ({ ...spacer, id: i + 1 }));
  assert.deepEqual(migrateLayout(full), full);
  assert.equal(migrateLayout([...full, { ...ad, id: 21 }]), null);
  assert.equal(migrateLayout([search, { ...ad, id: 1 }]), null);
  assert.equal(migrateLayout([search, { ...search, id: 2 }]), null);
  const grids = [1, 2, 3].map((id) => ({ ...grid, id, source: 'DAILY' }));
  assert.deepEqual(migrateLayout(grids), grids);
  assert.equal(migrateLayout([...grids, { ...grid, id: 4 }]), null);
});

// 共享额度按页核对，单个组件合法也不能绕过跨类型商品列表数或上传图数量限制。
test('新旧组件可以混排，分类和领券不可重复，独立商品查询与上传图各最多三个', () => {
  assert.deepEqual(migrateLayout(extended), extended);
  for (const block of [navigation, coupons]) {
    assert.equal(migrateLayout([...extended, { ...block, id: 12 }]), null);
  }
  const full = [...extended, { ...row, id: 12 }, { ...artwork, id: 13 }, { ...artwork, id: 14 }];
  assert.deepEqual(migrateLayout(full), full);
  for (const block of [row, grid, artwork]) assert.equal(migrateLayout([...full, { ...block, id: 15 }]), null);
});

// 计数按码点计算，处理补充平面汉字时不应误用 UTF-16 码元数量。非纯文本一律拒绝。
test('公告和格式化文字裁掉首尾空白，拒绝超限、脚本、链接或控制符', () => {
  for (const [block, limit] of [[notice, 80], [richText, 360]]) {
    const exact = '𠀀'.repeat(limit);
    assert.equal(migrateComponent({ ...block, text: ' ' + exact + ' ' }).text, exact);
    for (const text of [
      exact + '多', '', '  ', null, 1, '<strong>标题</strong>', '换\n行', '隐藏\x00内容',
      '\x7f', '\x9f', 'https://example.org', '访问 www.example.org', '//example', 'javascript:alert(1)',
    ]) assert.equal(migrateComponent({ ...block, text }), null);
  }
});

// 上传图只能引用不可变规范键。限制分类列数与文本样式，不允许为领券组件自行指定权益。
test('增量的图片、动作、样式和商品来源只接受受控值', () => {
  const invalid = [
    { ...artwork, target: 'PRIVATE' }, { ...artwork, imageKey: 'img_' + 'F'.repeat(32) },
    { ...artwork, imageKey: 'care' }, { ...artwork, imageData: 'url' },
    { ...row, source: 'OTC' }, { ...row, count: 7 }, { ...row, columns: 2 },
    { ...navigation, columns: 3 }, { ...coupons, amount: 100 },
    { ...richText, align: 'RIGHT' }, { ...richText, emphasis: 1 },
  ];
  for (const item of invalid) assert.equal(migrateComponent(item), null);
});
