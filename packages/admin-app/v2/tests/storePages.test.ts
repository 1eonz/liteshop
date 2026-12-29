/** 运营店铺页面管理回归。确认异步回执不能覆盖旧稿，发布和回退只承认对应快照。 */
import assert from 'node:assert/strict'
import test from 'node:test'
import type { StorePagesResponse } from '@liteshop/shared-types'
import { canInsert, layoutReducer, startEditor, templateBlocks, templateLayout, templateNames } from '../src/pages/settings/editor/model.ts'
import { matchesReceipt, sameLayout, saveBody, validPageName } from '../src/pages/settings/editor/pages.ts'
import { checkStorePages } from '../src/services/storePages/validation.ts'

const empty: StorePagesResponse = { revision: 1, pages: [], published: null, previous: null }
const components = templateLayout('standard')
const page = { pageId: 2, name: '春季', components }
const created = { ...empty, revision: 2, pages: [page] }
const home = { pageId: 2, revision: 3, components }
const published = { ...created, revision: 3, published: home }

/** 六种扩展组件共同进入同一历史。上传图只能在用户选图后添加，网格和横滑共享列表上限。 */
test('扩展装修使用同一份数量限制，文本与图片导入不携带外部链接', () => {
  const imageKey = 'img_' + 'a'.repeat(32)
  let history = startEditor(components)
  assert.equal(layoutReducer(history, { kind: 'add', type: 'ARTWORK_AD' }), history)
  for (const type of ['ARTWORK_AD', 'PRODUCT_ROW', 'NOTICE', 'CATEGORY_NAV', 'COUPONS', 'RICH_TEXT'] as const) {
    history = layoutReducer(history, { kind: 'add', type, imageKey })
    assert.ok(history.current.blocks.some(block => block.type === type))
  }
  const text = history.current.blocks.find(block => block.type === 'RICH_TEXT')
  assert.ok(text)
  assert.equal(layoutReducer(history, { kind: 'edit', block: { ...text, text: '<a>' } }), history)
  history = layoutReducer(history, { kind: 'add', type: 'PRODUCT_GRID' })
  for (const type of ['PRODUCT_GRID', 'PRODUCT_ROW', 'CATEGORY_NAV', 'COUPONS'] as const) {
    assert.equal(canInsert(history.current.blocks, type), false)
  }
  const data = checkStorePages({ ...published, published: {
    ...home, components: history.current.blocks, artworks: [
      { department: 'DAILY', imageKey, imageData: 'sample' },
      { department: 'PRIVATE', imageKey, imageData: 'hidden' },
    ],
  } })
  assert.deepEqual(data.published?.artworks?.map(item => item.department), ['DAILY'])
})

/** 复用草稿时只取独立布局。编辑轮播图也不能改写原页，最终保存必须是创建新页。 */
test('模板中心只复制当前店铺的有效布局，不继承页面号和发布快照', () => {
  const snapshot = structuredClone(published)
  const blocks = templateBlocks(published, page.pageId)
  assert.ok(blocks)
  assert.deepEqual(blocks, components)
  const carousel = blocks.find(block => block.type === 'CAROUSEL')
  assert.ok(carousel?.slides[0])
  carousel.slides[0].art = 'HEALTH'
  assert.deepEqual(published, snapshot)
  assert.deepEqual(saveBody(published.revision, undefined, '春季副本', blocks), {
    action: 'CREATE', revision: published.revision, name: '春季副本', components: blocks,
  })
  assert.equal(templateBlocks(empty, page.pageId), null)
  for (const name of templateNames) assert.deepEqual(templateBlocks(empty, name), templateLayout(name))
})

/** 动作只带契约字段，不能将未分配的页面编号作为空值提交。 */
test('新建、改名与空白草稿严格区分写入字段', () => {
  assert.deepEqual(saveBody(1, undefined, ' 春季 ', components), { action: 'CREATE', revision: 1, name: '春季', components })
  assert.deepEqual(saveBody(2, 2, ' 春季 ', []), { action: 'SAVE', revision: 2, pageId: 2, name: '春季', components: [] })
  for (const name of [' ', '秋'.repeat(33), 'www.example.cn', 'https://example.org', '<春季>']) {
    assert.equal(validPageName(name), false)
  }
  assert.ok(validPageName('春'.repeat(32)))
})

/** 读取后通过迁移统一字段顺序，重放时必须核对版本和内容，不能仅凭 HTTP 成功。 */
test('创建与保存都拒绝旧版本、跨版本或已被另一位操作者替换的快照', () => {
  const create = saveBody(1, undefined, page.name, components)
  assert.ok(matchesReceipt(empty, create, checkStorePages(created)))
  assert.equal(matchesReceipt(empty, create, empty), false)
  assert.equal(matchesReceipt(empty, create, published), false)
  const save = saveBody(2, 2, page.name, [])
  assert.equal(matchesReceipt(created, save, published), false)
  assert.ok(matchesReceipt(created, save, { ...created, revision: 3, pages: [{ ...page, components: [] }] }))
  assert.equal(sameLayout(components, templateLayout('fashion')), false)
})

/** 撤回后上一版仍指向原快照。回退生成新发布修订号，不能复用旧版本。 */
test('发布、撤回、恢复和删除均按当前店铺的目标核实', () => {
  assert.ok(matchesReceipt(created, { revision: 2, action: 'PUBLISH', pageId: 2 }, published))
  const withdrawn = { ...created, revision: 4, previous: home }
  assert.ok(matchesReceipt(published, { revision: 3, action: 'WITHDRAW' }, withdrawn))
  const restored = { ...published, revision: 5, published: { ...home, revision: 5 } }
  const restore = { revision: 4, action: 'RESTORE' } as const
  assert.ok(matchesReceipt(withdrawn, restore, restored))
  assert.equal(matchesReceipt(withdrawn, restore, { ...published, revision: 5 }), false)
  assert.ok(matchesReceipt(withdrawn, { revision: 4, action: 'DELETE', pageId: 2 }, { ...empty, revision: 5 }))
})

/** 不允许损坏组件、空白发布页或无法追溯到任何当前草稿的快照进入编辑器。 */
test('异常整店响应被拒绝，不能借空店占位覆盖数据', () => {
  assert.deepEqual(checkStorePages(empty), empty)
  assert.throws(() => checkStorePages({ ...published, revision: 0 }))
  assert.throws(() => checkStorePages({ ...published, pages: [page, page] }))
  assert.throws(() => checkStorePages({ ...published, pages: [] }))
  assert.throws(() => checkStorePages({ ...published, published: { ...home, components: [] } }))
  const invalid = structuredClone(created)
  const first = invalid.pages[0]?.components[0]
  assert.ok(first)
  Object.assign(first, { version: 2 })
  assert.throws(() => checkStorePages(invalid))
})
