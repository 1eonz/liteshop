/** 校验买家首页只消费安全快照，避免未知区块导致公示不可用或执行自定义跳转。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { publishedHome, adjacentSlide } from '../src/pages/home/layout.ts';
import { channelShop } from '../src/platform/catalogAccess.ts';

// 使用与运营台一致的五种预设。数字是单页内区块号，不是店铺商品的引用。
const base = { version: 1, preset: 'PLAIN' };
const banner = { art: 'RITUAL', target: 'DAILY' };
const search = { ...base, type: 'SEARCH', id: 1, hint: 'KEYWORD' };
const slides = { ...base, type: 'CAROUSEL', id: 2, slides: [banner, { art: 'CARE', target: 'CATALOG' }], intervalMs: 5000 };
const grid = { ...base, type: 'PRODUCT_GRID', id: 3, source: 'DAILY', columns: 2, count: 4 };
const spacer = { ...base, type: 'SPACER', id: 4, size: 'MEDIUM', preset: 'TINT' };
const ad = { ...base, type: 'IMAGE_AD', id: 5, banner: { art: 'HEALTH', target: 'GUIDE' } };
const home = { pageId: 2, revision: 3, components: [search, slides, grid, spacer, ad] };

// 上传图只能来自同一个快照，禁止拿历史图片或其他类目内容补齐新首页。
test('扩展首页保留六类区块及本店日用广告，拒绝受限图、损坏图和不明键', () => {
  const imageKey = 'img_' + 'ab'.repeat(16);
  const imageData = readFileSync('src/assets/care.jpg').toString('base64');
  const oversized = readFileSync('src/assets/products/towel.jpg').toString('base64');
  const art = { imageKey, imageData, department: 'DAILY' };
  const components = [
    { ...base, id: 1, type: 'CATEGORY_NAV', columns: 2 },
    { ...base, id: 2, type: 'NOTICE', text: '本店公告' },
    { ...base, id: 3, type: 'RICH_TEXT', text: '到店选购', align: 'CENTER', emphasis: true },
    { ...base, id: 4, type: 'PRODUCT_ROW', source: 'DAILY', count: 4 },
    { ...base, id: 5, type: 'COUPONS' },
    { ...base, id: 6, type: 'ARTWORK_AD', imageKey, target: 'GUIDE' },
  ];
  const current = { ...home, components, artworks: [art] };
  assert.deepEqual(publishedHome(current), current);
  for (const artworks of [undefined, [], [art, art], [{ ...art, imageData: oversized }], [{ ...art, imageKey: 'img_' + '00'.repeat(16) }],
    [{ ...art, department: 'OTC' }], [{ ...art, department: 'PRIVATE' }], [{ ...art, imageData: 'https://invalid' }]]) {
    assert.equal(publishedHome({ ...current, artworks }), null);
  }
  assert.deepEqual(publishedHome({ ...home, artworks: [art] }), home);
});

test('公开浏览收窄专区后仍能取同一发布顺序，布局与网络响应不共享引用', () => {
  const shop = channelShop({ privateEnabled: true, home }, true);
  assert.equal(shop.privateEnabled, false);
  const current = publishedHome(shop.home);
  assert.deepEqual(current, home);
  assert.notEqual(current.components[1].slides[0], banner);
  assert.deepEqual(publishedHome({ ...home, name: '任意额外字段' }), home);
});

test('旧店、未发布、损坏或纯空白页面回到固定首页，遇到非法动作不部分展示', () => {
  for (const value of [undefined, null, {}, { ...home, revision: 0 }, { ...home, pageId: '2' }]) {
    assert.equal(publishedHome(value), null);
  }
  for (const components of [
    [], [spacer], [search, { ...ad, version: 2 }], [search, { ...grid, priceCents: 10 }],
    [search, { ...ad, banner: { ...banner, target: 'https://example.org' } }], [search, { ...ad, type: 'HTML' }],
  ]) assert.equal(publishedHome({ ...home, components }), null);
});

test('轮播首尾衔接，暂停后的手动切换遵循相同次序', () => {
  assert.equal(adjacentSlide(0, 3, -1), 2);
  assert.equal(adjacentSlide(2, 3, 1), 0);
  assert.equal(adjacentSlide(0, 3, 1), 1);
});
