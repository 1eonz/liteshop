/** 空态仅接收本次筛选的存在性。核对恢复按钮逐层撤销，不能替用户切换类目、门店或访问资格。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogRecovery } from '../src/features/catalog/model.ts';
import { catalogWords } from '../src/words/catalog.ts';

const unfiltered = { page: 1, hasSearch: false, hasGroup: false, hasDepartment: false };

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
