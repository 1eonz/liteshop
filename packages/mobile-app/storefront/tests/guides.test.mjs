/** 公开检索、深链参数和原生 tab 路径均为无平台依赖的纯逻辑。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { guideKeys, matchGuides, readGuideKey } from '../src/guides.ts';
import { tabs, tabPath } from '../src/routes.ts';
import { messages } from '../src/i18n.ts';

test('四个 tab 的相对路径唯一且具备中文名称', () => {
  assert.deepEqual(tabs.map(tabPath), [
    'pages/home/index', 'pages/catalog/index', 'pages/cart/index', 'pages/account/index',
  ]);
  assert.equal(new Set(tabs.map((tab) => messages[tab])).size, 4);
});

test('服务页只接受公开主题的完整标识，未知值返回总览', () => {
  for (const key of guideKeys) assert.equal(readGuideKey(key), key);
  for (const value of [undefined, '', 'unknown', 'care?x=1', '../../private', 'toString']) {
    assert.equal(readGuideKey(value), undefined);
  }
});

test('公开检索能匹配正文和标题，空查询恢复列表，未知内容不返回条目', () => {
  assert.deepEqual(matchGuides('  '), guideKeys);
  assert.deepEqual(matchGuides('  剂型 '), ['health']);
  assert.deepEqual(matchGuides('包装配送'), ['delivery']);
  assert.deepEqual(matchGuides('无匹配的示例'), []);
});
