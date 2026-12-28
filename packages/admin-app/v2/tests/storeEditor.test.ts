/** 本地布局的复合回归，重点检查操作顺序、历史分支、配置边界和导入失败。 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { migrateLayout } from '@liteshop/shared-types/layout'
import { canInsert, layoutReducer, startEditor, templateLayout } from '../src/pages/settings/editor/model.ts'
import { readLayoutFile } from '../src/pages/settings/editor/files.ts'

/** 不同入口均使用相同的共享迁移器，避免预览能读但导出后无法再次编辑。 */
test('四份模板均可通过共享校验并原样导回', async () => {
  for (const name of ['standard', 'fashion', 'market', 'empty'] as const) {
    const layout = templateLayout(name)
    assert.deepEqual(migrateLayout(layout), layout)
    assert.deepEqual(await readLayoutFile(new Blob([JSON.stringify(layout)])), layout)
  }
})

/** 快速拖放使用移动前的缝隙位置，空白插入和相邻原位移动不能让数组漏项。 */
test('插入、拖到末尾、上移和下移都可以精确撤回', () => {
  const initial = startEditor(templateLayout('standard'))
  const inserted = layoutReducer(initial, { kind: 'add', type: 'SPACER', at: 0 })
  const moved = layoutReducer(inserted, { kind: 'move', id: 4, at: 4 })
  assert.deepEqual(moved.current.blocks.map(item => item.id), [1, 2, 3, 4])
  assert.equal(layoutReducer(moved, { kind: 'move', id: 4, at: 4 }), moved)
  const up = layoutReducer(moved, { kind: 'up' })
  assert.deepEqual(layoutReducer(up, { kind: 'down' }).current, moved.current)
  assert.deepEqual(layoutReducer(moved, { kind: 'undo' }).current, inserted.current)
  assert.deepEqual(layoutReducer(layoutReducer(inserted, { kind: 'undo' }), { kind: 'redo' }).current, inserted.current)
})

/** 高位 id、深层数组和旧选择都不能污染副本或破坏旧快照。 */
test('复制轮播独立分配编号，编辑帧、删除和撤销保持原图', () => {
  const layout = templateLayout('standard')
  const old = layout[1]
  assert.ok(old?.type === 'CAROUSEL')
  old.id = 2147483647
  const copied = layoutReducer(startEditor(layout), { kind: 'copy' })
  const clone = copied.current.blocks[2]
  assert.ok(clone?.type === 'CAROUSEL')
  assert.equal(clone.id, 2)
  assert.notEqual(clone.slides, old.slides)
  const updated = layoutReducer(copied, { kind: 'edit', block: { ...clone, slides: [...clone.slides].reverse() } })
  assert.equal(old.slides[0]?.art, 'RITUAL')
  const removed = layoutReducer(updated, { kind: 'remove' })
  assert.deepEqual(removed.current.blocks, layout)
  assert.deepEqual(layoutReducer(removed, { kind: 'undo' }).current, updated.current)
})

/** 所有编辑都走同一校验，按钮所示限制与快捷键处理保持一致。 */
test('重复搜索、过多商品网格和超出容量不记录脏稿', () => {
  let state = startEditor(templateLayout('standard'))
  assert.equal(canInsert(state.current.blocks, 'SEARCH'), false)
  assert.equal(layoutReducer(state, { kind: 'add', type: 'SEARCH' }), state)
  for (let i = 0; i < 2; i++) state = layoutReducer(state, { kind: 'add', type: 'PRODUCT_GRID' })
  assert.equal(canInsert(state.current.blocks, 'PRODUCT_GRID'), false)
  assert.equal(layoutReducer(state, { kind: 'copy' }), state)
  for (let i = 0; i < 15; i++) state = layoutReducer(state, { kind: 'add', type: 'SPACER' })
  assert.equal(state.current.blocks.length, 20)
  assert.equal(layoutReducer(state, { kind: 'copy' }), state)
})

/** 超过容量时最早的操作出栈；浏览组件不清空重做，新的编辑才清空。 */
test('历史最多 50 步，模板替换与选中项各自处理', () => {
  let state = startEditor(templateLayout('empty'))
  for (let i = 0; i < 54; i++) {
    state = layoutReducer(state, { kind: 'replace', blocks: templateLayout(i % 2 ? 'market' : 'fashion') })
  }
  assert.equal(state.past.length, 50)
  const back = layoutReducer(state, { kind: 'undo' })
  const selected = layoutReducer(back, { kind: 'select', id: 2 })
  assert.equal(selected.future.length, 1)
  assert.equal(layoutReducer(selected, { kind: 'remove' }).future.length, 0)
  for (let i = 0; i < 50; i++) state = layoutReducer(state, { kind: 'undo' })
  assert.equal(state.future.length, 50)
  assert.equal(layoutReducer(state, { kind: 'undo' }), state)
})

/** 过大、缺少组件字段或带外部链接的文件不能触发局部导入。 */
test('文件边界按字节判断，拒绝未知配置，失败后可重新读取', async () => {
  assert.equal(await readLayoutFile(new Blob(['大'.repeat(22000)])), 'tooLarge')
  assert.equal(await readLayoutFile(new Blob(['{'])), 'invalid')
  const bad = [...templateLayout('standard'), { url: 'https://example.invalid' }]
  assert.equal(await readLayoutFile(new Blob([JSON.stringify(bad)])), 'invalid')
  assert.deepEqual(await readLayoutFile(new Blob(['[]'])), [])
})
