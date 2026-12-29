/** 配置校验、路径约束、编辑历史和文件并发边界。测试只在操作系统的独立临时目录写入合成项目。 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MAX_BYTES, href, readProject, sections } from '../src/site/schema'
import { change, travel, initial, createBlock, move } from '../studio/model'
import { current, save, StaleDraft } from '../studio/server/files'
import { publicOrigin } from '../src/site/load'

const raw = readFileSync('content/site.json', 'utf8')
/** 四页默认原始样例只负责提供基础结构，操作者可改变名称和路由。 */
test('首页切换后旧链接自动解析，支持指定锚点', () => {
  const site = readProject(raw)
  const next = site.pages.find((p) => p.id !== site.home)!
  assert.equal(href(site, { page: next.id }), '/' + next.slug + '/')
  site.home = next.id
  assert.equal(href(site, { page: next.id, anchor: next.blocks[0].id }), '/#block-' + next.blocks[0].id)
})
/** 所有组件预设经过与导入相同的白名单，不能产生任意链接、标签、样式或未知版本。 */
test('两种框架与十三种正文组件都可序列化', () => {
  const site = readProject(raw)
  assert.equal(sections.length + 2, 15)
  site.pages[0].blocks = [createBlock('Hero'), ...sections.map((type) => createBlock(type))]
  site.footer.links = []
  site.navbar.cta = undefined
  site.pages.forEach((p) =>
    p.blocks.forEach((b) => {
      b.links = []
    }),
  )
  assert.deepEqual(
    JSON.parse(JSON.stringify(readProject(JSON.stringify(site)))),
    JSON.parse(JSON.stringify(site)),
  )
})
/** 任意无效字段都会阻止整份配置替换，避免跳过坏字段后误写好版本。 */
test('拒绝越界、冲突路径、脚本、外链、未知字段、重复 ID 与失效锚点', () => {
  const site = readProject(raw)
  const [p, q] = site.pages
  const invalid = [
    { ...site, version: 2 },
    { ...site, brand: '<script>alert(1)</script>' },
    { ...site, home: 'deleted' },
    { ...site, footer: { ...site.footer, href: 'javascript:alert(1)' } },
    { ...site, navbar: { ...site.navbar, cta: { label: '跳转', page: p.id, anchor: 'no-such-anchor' } } },
    ...['admin', 'api', '../foo', 'https://example.com', 'abc/def', q.slug].map((slug) => ({
      ...site,
      pages: [{ ...p, slug }, q],
    })),
    { ...site, pages: [{ ...p, blocks: [p.blocks[0], p.blocks[0]] }, q] },
  ]
  for (const value of invalid) assert.throws(() => readProject(JSON.stringify(value)))
  assert.throws(() => readProject('a'.repeat(MAX_BYTES + 1)))
  assert.throws(() => readProject('!'))
})
/** 操作不会改变原稿，重做之后再编辑必须清除之前的分支。 */
test('排序、历史上限、撤销与重做', () => {
  let state = initial(readProject(raw))
  const begin = state.current.site.brand
  state = change(state, (frame) => move(frame.site.pages, 0, 1))
  assert.equal(state.current.site.pages[1].id, state.current.page)
  for (let i = 0; i < 55; i++)
    state = change(state, (frame) => {
      frame.site.brand = begin + i
    })
  assert.equal(state.past.length, 50)
  const back = travel(state)
  assert.equal(back.current.site.brand, begin + '53')
  assert.equal(travel(back, true).current.site.brand, begin + '54')
  assert.equal(
    change(back, (frame) => {
      frame.site.brand = begin
    }).future.length,
    0,
  )
})
/** 不把网站来源当作任意可插入的外链。 */
test('站点来源只使用 HTTPS 根地址', () => {
  assert.equal(publicOrigin(), undefined)
  assert.equal(publicOrigin('https://example.org/'), 'https://example.org')
  for (const path of [
    'javascript:abc',
    'http://example.org',
    'https://user@example.org',
    'https://example.org/?q=1',
    'https://example.org/other',
  ])
    assert.throws(() => publicOrigin(path))
})
/** 真实临时文件验证陈旧修订和错误内容无法覆盖最新成功版本。 */
test('陈旧窗口或无效内容不得覆盖有效原稿', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'qihe-site-test-'))
  const file = join(folder, 'draft.json')
  try {
    await writeFile(file, raw)
    const original = await current(file)
    const edited = JSON.stringify({ ...original.project, brand: '测试门店' })
    const updated = await save(file, original.revision, edited)
    await assert.rejects(save(file, original.revision, raw), StaleDraft)
    await assert.rejects(save(file, updated.revision, '{}'))
    assert.equal((await current(file)).project.brand, '测试门店')
  } finally {
    await unlink(file)
    await rmdir(folder)
  }
})
