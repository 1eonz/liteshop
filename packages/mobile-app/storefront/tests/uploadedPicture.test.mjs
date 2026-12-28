/** 运行期商品图沿用门店与声明边界。只用本地图片及合成标记检查 URI，不依赖微信解码器。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

globalThis.__SHOP_CODE__ = 'north';
globalThis.__APPROVED_SHOPS__ = [{ code: 'north' }, { code: 'south' }];
globalThis.__STORE_ARTWORK__ = { 'north:DAILY:packaged': '/artwork/packaged.jpg' };
const { productArt, canDisplayProduct, visibleCart, visibleCatalog } = await import('../src/features/catalog/artwork.ts');
const { changePass, signOut, syncStoreAccess, useBuyer } = await import('../src/store/session.ts');
const { queryClient } = await import('../src/api/query.ts');

// 用本地合法 JPEG 验证普通路径，合成序列仅压测标记和长度，像素真实性由服务端重编码保证。
const imageData = readFileSync('src/assets/products/ring.jpg').toString('base64');
const product = { department: 'DAILY', imageKey: 'img_' + 'a2'.repeat(16), imageData };

/** 末尾 FF D9 横跨不同的 Base64 分组，允许零、一或两个填充等号。 */
function jpegMarkers(size) {
  const bytes = Buffer.alloc(size);
  bytes.set([0xff, 0xd8, 0xff]);
  bytes.set([0xff, 0xd9], size - 2);
  return bytes.toString('base64');
}

test('上传图仅允许固定 JPEG 前缀，完整核对边界、文件尾和填充，不覆盖随包键', () => {
  for (const raw of [imageData, jpegMarkers(24574), jpegMarkers(24575), jpegMarkers(24576)]) {
    assert.equal(productArt({ ...product, imageData: raw }), 'data:image/jpeg;base64,' + raw);
  }
  for (const bad of [
    undefined, '', {}, 'https://example.org/test.jpg', 'data:image/jpeg;base64,' + imageData,
    jpegMarkers(24577), imageData.slice(4), imageData.slice(0, -4), imageData + '\n',
    jpegMarkers(10).slice(0, -3) + 'R==', jpegMarkers(12).slice(0, -1) + 'a',
  ]) assert.equal(productArt({ ...product, imageData: bad }), undefined);
  for (const badKey of ['img_' + 'A'.repeat(32), product.imageKey.slice(1), product.imageKey + '1', 'https://example.org']) {
    assert.equal(productArt({ ...product, imageKey: badKey }), undefined);
  }
  assert.equal(productArt({ ...product, imageKey: 'packaged' }), '/artwork/packaged.jpg');
});

test('未声明、撤销声明和切店后清除上传图，关停的专区只能确认原单明细', () => {
  const store = { code: 'north', privateEnabled: true, revision: 1 };
  const item = { ...product, department: 'PRIVATE', skuId: 'a', quantity: 1 };
  syncStoreAccess(store);
  assert.equal(productArt(item), undefined);
  assert.deepEqual(visibleCatalog({ list: [item], total: 1 }).list, []);
  const blocked = visibleCart({ items: [item] }).items[0];
  assert.equal(blocked.skuId, item.skuId);
  assert.equal(blocked.imageData, undefined);
  changePass({ expiresAt: '2099-01-01T00:00:00Z' });
  assert.equal(canDisplayProduct(item), true);
  const key = ['buyer', useBuyer.getState().scope, 'cart'];
  queryClient.setQueryData(key, visibleCart({ items: [item] }));
  syncStoreAccess({ ...store, privateEnabled: false });
  assert.equal(queryClient.getQueryData(key), undefined);
  assert.equal(productArt(item), undefined);
  changePass({ expiresAt: '2099-01-01T00:00:00Z' });
  assert.ok(productArt(item));
  assert.equal(canDisplayProduct(item), false);
  signOut('south');
  assert.equal(productArt(item), undefined);
});
