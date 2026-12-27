/** 核准图片随包分发。构建清单、实际文件选择和运行期访问分别验证，离线测试完全不连接服务。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { approvedArtwork, buildArtwork } from '../config/artwork.ts';
import { resolveEnvironment } from '../config/environment.ts';

const origin = 'https://shop.example.org';
const first = resolveEnvironment('weapp', 'release', origin, 'wx0000000000000000', undefined, 'north');
const listed = JSON.stringify({ north: { DAILY: ['care-1'], PRIVATE: ['care-2'] }, south: { OTC: ['care-3'] } });

test('正式图片键不能是演示图、网址、跨店同名或同店跨类目同名', () => {
  assert.equal(approvedArtwork(listed).length, 3);
  for (const invalid of [
    [], null, { north: [] }, { north: { RX: [] } }, { north: { DAILY: 'care' } },
    { north: { DAILY: ['a', 'a'] } }, { north: { DAILY: ['a'], PRIVATE: ['a'] } },
    { north: { DAILY: ['a'] }, south: { DAILY: ['a'] } }, { 'north?': { DAILY: [] } },
    ...['towel', 'ring', 'https://example.org', '../other', 'A', 'a'.repeat(65), null].map((key) => ({ north: { DAILY: [key] } })),
  ]) assert.throws(() => approvedArtwork(JSON.stringify(invalid)), /QIHE_APPROVED_ARTWORK/);
  assert.throws(() => approvedArtwork('{'), /QIHE_APPROVED_ARTWORK/);
});

test('正式包缺图不回退到演示插图，H5 不索取其他店和私密图文件', () => {
  assert.deepEqual(buildArtwork(first).index, {});
  assert.throws(() => buildArtwork(first, listed), /STOREFRONT_ARTWORK_DIR/);
  assert.throws(() => buildArtwork(first, listed, resolve('src/assets/products')), /ENOENT/);
  const publicOnly = resolveEnvironment('h5', 'release', origin, undefined, undefined, 'north');
  const hidden = JSON.stringify({ north: { PRIVATE: ['care-2'] }, south: { OTC: ['care-3'] } });
  assert.equal(buildArtwork(publicOnly, hidden).files.size, 0);
  const example = resolveEnvironment('h5', 'release', origin, undefined, undefined, 'qihe');
  assert.equal(buildArtwork(example).files.size, 7);
  assert.ok(!Object.keys(buildArtwork(example).index).some((key) => key.includes('PRIVATE')));
  assert.equal(buildArtwork({ ...example, origin: 'https://real.example.org' }).files.size, 0);
  assert.equal(buildArtwork({ ...first, shopCode: 'qihe', shops: [...first.shops, { code: 'qihe' }] }).files.size, 1);
});

// 构建常量仅注入当前测试进程，模拟同一应用的两家独立门店。
globalThis.__SHOP_CODE__ = 'north';
globalThis.__APPROVED_SHOPS__ = [{ code: 'north' }, { code: 'south' }];
globalThis.__STORE_ARTWORK__ = {
  'north:DAILY:care-1': '/artwork/care-1.jpg', 'north:PRIVATE:care-2': '/artwork/care-2.jpg',
  'south:OTC:care-3': '/artwork/care-3.jpg',
};
const { changePass, signOut, syncStoreAccess } = await import('../src/store/session.ts');
const { canDisplayProduct, productArt, visibleCatalog, visibleCart } = await import('../src/features/catalog/artwork.ts');

test('分组、检索、购物车和历史原单不能越店取图，私密访问需要有效声明', () => {
  const shop = { code: 'north', privateEnabled: true, otcEnabled: true, revision: 1 };
  syncStoreAccess(shop);
  const daily = { department: 'DAILY', imageKey: 'care-1', categoryId: 'a' };
  const restricted = { department: 'PRIVATE', imageKey: 'care-2', categoryId: 'b', title: '受限示例' };
  const otc = { department: 'OTC', imageKey: 'care-3' };
  const categories = [
    { department: 'DAILY', id: 'a', active: true },
    { department: 'PRIVATE', id: 'b', active: true },
    { department: 'DAILY', id: 'c', active: false },
  ];
  const response = { list: [daily, restricted, otc], categories, total: 75 };
  assert.deepEqual(visibleCatalog(response), { list: [daily], categories: [categories[0]], total: 1, missingArtwork: false });
  // 新版货架多出一整页当前包没有的核准图时，保留页码与总数，不能把后续商品一并藏掉。
  const missing = { ...daily, imageKey: 'new-cover' };
  const next = visibleCatalog({ ...response, list: [missing], page: 1, size: 1 }, 'DAILY');
  assert.equal(next.total, 75);
  assert.equal(next.missingArtwork, true);
  assert.equal(next.list.length, 0);
  const mixed = visibleCatalog({ ...response, list: [missing, daily] }, 'DAILY');
  assert.deepEqual(mixed.list, [daily]);
  assert.equal(mixed.total, 75);
  assert.equal(mixed.missingArtwork, true);
  assert.equal(productArt(restricted), undefined);
  assert.equal(productArt({ ...restricted, department: 'DAILY' }), undefined);
  const blocked = visibleCart({ items: [{ ...restricted, skuId: 'item', quantity: 2 }] }).items[0];
  assert.equal(blocked.title, '');
  assert.equal(blocked.imageKey, '');
  assert.equal(blocked.quantity, 2);
  assert.equal(blocked.skuId, 'item');
  assert.ok(blocked.blockedReason);
  changePass({ expiresAt: '2099-01-01T00:00:00Z' });
  assert.deepEqual(visibleCatalog(response, 'PRIVATE', 'b').list, [restricted]);
  assert.deepEqual(visibleCatalog(response, 'PRIVATE', 'a').list, []);
  assert.deepEqual(visibleCart({ items: [restricted] }).items, [restricted]);
  syncStoreAccess({ ...shop, privateEnabled: false });
  changePass({ expiresAt: '2099-01-01T00:00:00Z' });
  assert.equal(productArt(restricted), '/artwork/care-2.jpg');
  assert.equal(canDisplayProduct(restricted), false);
  signOut('south');
  syncStoreAccess({ ...shop, code: 'south' });
  assert.equal(productArt(daily), undefined);
  assert.equal(canDisplayProduct(otc), true);
});
