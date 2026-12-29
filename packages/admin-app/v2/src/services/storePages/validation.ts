/** 校验网络返回的全店布局，统一字段顺序后再交给编辑历史和草稿比较逻辑。 */
import type { StoreHome, StoreLayout, StorePagesResponse } from '@liteshop/shared-types'
import { migrateLayout } from '@liteshop/shared-types/layout'
import { common } from '../../i18n/common.ts'
import { RequestError } from '../http/protocol.ts'

/** 只接收正整数版本和页面编号，不兼容数据不能被当作空店。 */
function positive(value: number) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new RequestError(common.invalid)
  return value
}

/** 草稿可以为空，已发布布局必须有一个非空白组件。 */
function checkedBlocks(value: StoreLayout, published = false) {
  const blocks = migrateLayout(value)
  if (!blocks || (published && !blocks.some(block => block.type !== 'SPACER'))) throw new RequestError(common.invalid)
  return blocks
}

/** 检查快照归属及版本，出错保留人工重新读取路径，绝不丢块重写。 */
export function checkStorePages(data: StorePagesResponse): StorePagesResponse {
  const revision = positive(data.revision)
  const ids = new Set<number>()
  if (!Array.isArray(data.pages) || data.pages.length > 20) throw new RequestError(common.invalid)
  const pages = data.pages.map(page => {
    const pageId = positive(page.pageId)
    if (pageId > revision || ids.has(pageId) || typeof page.name !== 'string' || !page.name.trim()) {
      throw new RequestError(common.invalid)
    }
    ids.add(pageId)
    return { pageId, name: page.name, components: checkedBlocks(page.components) }
  })
  /** 当前和上一快照只可指向存在的店内页面，版本不能晚于本次读取。 */
  function snapshot(value: StoreHome | null) {
    if (value === null) return null
    if (!value || !ids.has(value.pageId) || positive(value.revision) > revision) throw new RequestError(common.invalid)
    const components = checkedBlocks(value.components, true)
    const keys = new Set(components.flatMap(block => block.type === 'ARTWORK_AD' ? [block.imageKey] : []))
    // 快照仅保留展示所需的日用图。外层布局导出和保存仍只读取 components。
    const artworks = value.artworks?.filter(item => item.department === 'DAILY' && keys.has(item.imageKey))
    return { pageId: value.pageId, revision: value.revision, components, ...(artworks ? { artworks } : {}) }
  }
  return { revision, pages, published: snapshot(data.published), previous: snapshot(data.previous) }
}
