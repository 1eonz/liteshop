/** 正文新建、复制、重排和历史记录的纯函数。只改变本地草稿，不修改已保存的快照。 */
import { type Project, type SiteBlock, type WebPage } from '../src/site/schema'
import { names, words } from './words'
/** 原始内容、选择和撤销栈共同切换，恢复删除页面后仍能继续编辑。 */
export interface Frame {
  site: Project
  page: string
  selected: string
}
/** 编辑历史仅保留最近 50 次，克隆当前版本后再修改，撤销后新操作清空重做。 */
export interface History {
  past: Frame[]
  current: Frame
  future: Frame[]
}
/** 原稿读取和导入时默认打开指定首页的首个区块。 */
export function initial(site: Project): History {
  const page = site.pages.find((p) => p.id === site.home)!
  return { past: [], current: { site, page: page.id, selected: page.blocks[0].id }, future: [] }
}
/** 将用户修改加入历史栈，直接选中区块由视图处理，不污染撤销。 */
export function change(history: History, edit: (frame: Frame) => void): History {
  const current = structuredClone(history.current)
  edit(current)
  return { past: [...history.past.slice(-49), history.current], current, future: [] }
}
/** 按需撤销或重做。没有目标时原样返回，避免空栈导致画布丢失。 */
export function travel({ past, current, future }: History, redo = false): History {
  if (redo && future.length) return { past: [...past, current], current: future[0], future: future.slice(1) }
  if (!redo && past.length)
    return { past: past.slice(0, -1), current: past[past.length - 1], future: [current, ...future] }
  return { past, current, future }
}
/** 新建标识仅使用浏览器本地 UUID，不将用户文字拼成 URL。 */
export function key() {
  return 'b-' + crypto.randomUUID()
}
/** 条目默认不含价格或评价事实，发布前由编辑人员按实际资料填写。 */
export function createBlock(type: SiteBlock['type']): SiteBlock {
  return {
    version: 1,
    type,
    id: key(),
    title: type === 'Divider' ? '' : names[type],
    body: '',
    motion: 'none',
    tone: 'paper',
    columns: 3,
    align: 'start',
    reverse: false,
    image: type === 'Hero' ? 'ritual' : 'care',
    links: [],
    items: ['Stats', 'FAQ', 'Features', 'LogoWall', 'Testimonials', 'Pricing'].includes(type)
      ? [{ title: words.newItem, body: '' }]
      : [],
  }
}
/** 新建独立页面，不共享原页的 SEO 或锚点引用。 */
export function createPage(): WebPage {
  const id = key()
  return {
    id,
    slug: id,
    name: words.newPage,
    seo: { title: words.newPage, keywords: '', description: words.newPage, index: false, image: 'care' },
    blocks: [createBlock('Section')],
  }
}
/** 只允许在同一页的有效索引之间移动。 */
export function move<T>(items: T[], index: number, offset: number) {
  if (index < 0 || index >= items.length || index + offset < 0 || index + offset >= items.length) return
  const [item] = items.splice(index, 1)
  items.splice(index + offset, 0, item)
}
