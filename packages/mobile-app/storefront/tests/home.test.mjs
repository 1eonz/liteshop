/** 校验买家首页只消费安全快照，避免未知区块导致公示不可用或执行自定义跳转。 */
import assert from 'node:assert/strict';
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
