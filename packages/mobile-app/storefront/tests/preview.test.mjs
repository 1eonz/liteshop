/** 仅使用合成场景码验证入口过滤和到期撤下，禁止在测试输出包含实际预览授权。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { activePreview, validPreviewCode } from '../src/service/preview/model.ts';

test('短码严格限制为 32 位，缺少有效期、已经过期或未知布局均拒绝', () => {
  assert.ok(validPreviewCode('a'.repeat(32)));
  for (const code of ['a'.repeat(31), 'a'.repeat(33), 'G'.repeat(32), '_'.repeat(32), '/', 'https://example.org', null]) {
    assert.ok(!validPreviewCode(code));
  }
  const home = {
    pageId: 2, revision: 1, previewExpiresAt: '2030-01-01T00:00:00Z',
    components: [{ type: 'SEARCH', version: 1, preset: 'PLAIN', hint: 'PRODUCT', id: 1 }],
  };
  const end = Date.parse(home.previewExpiresAt);
  assert.ok(activePreview(home, end - 1));
  assert.equal(activePreview(home, end), undefined);
  assert.equal(activePreview({ ...home, previewExpiresAt: undefined }, end - 1), undefined);
  assert.equal(activePreview({ ...home, components: [] }, end - 1), undefined);
});
