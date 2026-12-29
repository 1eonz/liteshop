/** 空态仅接收本次筛选的存在性。核对恢复按钮逐层撤销，不能替用户切换类目、门店或访问资格。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogBatch, catalogRecovery } from '../src/features/catalog/model.ts';
import { catalogWords } from '../src/words/catalog.ts';

const unfiltered = { page: 1, hasSearch: false, hasGroup: false, hasDepartment: false };

test('分类和搜索每次只取四件，三批覆盖原十二件且上一页可按原参数重取', () => {
  const ids = Array.from({ length: 12 }, (_, index) => index);
  // 以接口的页码和条数计算边界，防止更改每批大小时重复或跳过中间项。
  const batches = [1, 2, 3].map((page) => catalogBatch(page));
  const products = batches.flatMap(({ page, size, paginated }) => {
    assert.equal(size, 4);
    assert.equal(paginated, true);
    return ids.slice((page - 1) * size, page * size);
  });
  assert.deepEqual(products, ids);
  assert.deepEqual(catalogBatch(2), batches[1]);
});

test('在搜索末页清空条件时首页立即恢复首批，已发布网格保留配置件数', () => {
  assert.deepEqual(catalogBatch(3, true), { page: 1, size: 4, paginated: false });
  assert.deepEqual(catalogBatch(3, false, 8), { page: 1, size: 8, paginated: false });
});

test('首页与分类搜索无结果只清关键词，分组内清空后允许再回到本类全部分组', () => {
  const grouped = { ...unfiltered, hasGroup: true, hasDepartment: true };
  for (const context of [unfiltered, grouped]) {
    const guidance = catalogRecovery({ ...context, hasSearch: true });
    assert.equal(guidance.action, 'clear');
    assert.equal(guidance.title, catalogWords.none);
    assert.equal(guidance.label, catalogWords.clearSearch);
  }
  const group = catalogRecovery(grouped);
  assert.equal(group.action, 'groups');
  assert.equal(group.label, catalogWords.showGroups);
  assert.equal(group.title, catalogWords.groupEmpty);
});

test('原末页消失时先回第一页，未筛选的空店与空类目只重读自己的目录', () => {
  const stale = catalogRecovery({ page: 3, hasSearch: true, hasGroup: true, hasDepartment: true });
  assert.equal(stale.action, 'first');
  assert.equal(stale.label, catalogWords.firstPage);
  const store = catalogRecovery(unfiltered);
  const section = catalogRecovery({ ...unfiltered, hasDepartment: true });
  assert.equal(store.title, catalogWords.noStoreItems);
  assert.equal(section.title, catalogWords.noDepartmentItems);
  for (const guidance of [store, section]) {
    assert.equal(guidance.action, 'reload');
    assert.equal(guidance.label, catalogWords.reload);
    assert.ok(guidance.description);
  }
});
