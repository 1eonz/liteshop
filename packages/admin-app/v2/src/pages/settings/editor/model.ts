/** 单页内存编辑器。只让合法的布局进入历史和导出文件，界面选中态不属于对外配置。 */
import { migrateLayout } from '@liteshop/shared-types/layout'
import { produce } from 'immer'
import type { StoreBlock, StoreLayout } from '@liteshop/shared-types/layout'
import type { StorePagesResponse } from '@liteshop/shared-types'
import { editorCopy as copy } from './copy.ts'

/** 侧栏插入和模板共用初始值，每次都创建独立的轮播帧与图片设置。 */
function makeBlock(type: StoreBlock['type'], id: number, imageKey?: string): StoreBlock | undefined {
  const base = { id, version: 1, preset: 'PLAIN' } as const
  switch (type) {
    case 'SEARCH': return { ...base, type, hint: 'PRODUCT' }
    case 'IMAGE_AD': return { ...base, type, banner: { art: 'CARE', target: 'DAILY' } }
    case 'CAROUSEL': return {
      ...base, type, slides: [{ art: 'RITUAL', target: 'DAILY' }, { art: 'HEALTH', target: 'GUIDE' }], intervalMs: 5000,
    }
    case 'PRODUCT_GRID': return { ...base, type, columns: 2, count: 4, source: 'FEATURED' }
    case 'SPACER': return { ...base, type, size: 'MEDIUM' }
    case 'PRODUCT_ROW': return { ...base, type, source: 'DAILY', count: 4 }
    case 'CATEGORY_NAV': return { ...base, type, columns: 4 }
    case 'COUPONS': return { ...base, type }
    case 'NOTICE': return { ...base, type, text: copy.defaultNotice }
    case 'RICH_TEXT': return { ...base, type, text: copy.defaultText, align: 'LEFT', emphasis: false }
    case 'ARTWORK_AD': return imageKey ? { ...base, type, imageKey, target: 'DAILY' } : undefined
  }
}

/** 三种模板体现不同的图文密度和商品排列。文件只保留组件，模板名称与门店身份不外发。 */
const templates = {
  standard: ['SEARCH', 'CAROUSEL', 'PRODUCT_GRID'],
  fashion: ['IMAGE_AD', 'SPACER', 'PRODUCT_GRID'],
  market: ['SEARCH', 'PRODUCT_GRID', 'IMAGE_AD', 'PRODUCT_GRID'],
  empty: [],
} as const

/** 可选模板和空白画布的本地标识。 */
export type TemplateName = keyof typeof templates

// 侧栏和模板中心保持相同的内置模板顺序。
export const templateNames = Object.keys(templates) as TemplateName[]

/** 来源仅允许内置标识或本次查询中实际存在的页面。通过迁移器取得深拷贝，避免复用旧页面元数据。 */
export function templateBlocks(data: StorePagesResponse, source: TemplateName | number) {
  if (typeof source === 'string') return templateLayout(source)
  const page = data.pages.find(item => item.pageId === source)
  return page ? migrateLayout(page.components) : null
}

/** 新建模板时重置区块编号，避免把上一个页面的选中项带过来。 */
export function templateLayout(name: TemplateName): StoreLayout {
  const blocks = templates[name].map((type, index): StoreBlock => {
    const block = makeBlock(type, index + 1)
    if (!block) throw new Error('Invalid built-in block')
    if (block.type !== 'PRODUCT_GRID') return block
    if (name === 'fashion') return { ...block, columns: 1, count: 2 }
    if (name === 'market' && index === 1) return { ...block, source: 'DAILY', count: 2, preset: 'TINT' }
    return block
  })
  // 初始模板也要经过共享迁移，统一字段顺序，避免首次建页后把相同布局误判为冲突。
  const checked = migrateLayout(blocks)
  if (!checked) throw new Error('Invalid built-in template')
  return checked
}

/** 每条快照保存当时选择，撤销删除后可以接着编辑原组件。 */
interface LayoutFrame {
  blocks: StoreLayout
  selected?: number
}

/** 只有内容更改计入历史，最多保留最近 50 次。 */
export interface LayoutHistory {
  past: LayoutFrame[]
  current: LayoutFrame
  future: LayoutFrame[]
}

/** 新建空历史，通用模板默认选中轮播图。 */
export function startEditor(blocks: StoreLayout): LayoutHistory {
  const selected = blocks.find(block => block.type === 'CAROUSEL') ?? blocks[0]
  return { past: [], current: { blocks, selected: selected?.id }, future: [] }
}

/** 按钮、快捷键、拖放和文件导入共用的编辑操作。at 是原数组中插入缝隙的位置。 */
export type LayoutAction =
  | { kind: 'select'; id: number }
  | { kind: 'undo' | 'redo' | 'remove' | 'copy' | 'up' | 'down' }
  | { kind: 'move'; id: number; at: number }
  | { kind: 'add'; type: StoreBlock['type']; at?: number; imageKey?: string }
  | { kind: 'edit'; block: StoreBlock }
  | { kind: 'replace'; blocks: StoreLayout }

/** 组件上限与共享迁移校验一致，按钮提前显示不可添加状态。 */
export function canInsert(blocks: StoreLayout, type: StoreBlock['type']) {
  if (blocks.length >= 20) return false
  if (['SEARCH', 'COUPONS', 'CATEGORY_NAV'].includes(type)) return !blocks.some(block => block.type === type)
  if (type === 'ARTWORK_AD') return blocks.filter(block => block.type === type).length < 3
  if (type === 'PRODUCT_GRID' || type === 'PRODUCT_ROW') {
    return blocks.filter(block => block.type === 'PRODUCT_GRID' || block.type === 'PRODUCT_ROW').length < 3
  }
  return true
}

/** 取第一个空闲正整数，避免导入的编号已经达到上限时产生无效副本。 */
function freeId(blocks: StoreLayout) {
  let candidate = 1
  while (blocks.some(block => block.id === candidate)) candidate++
  return candidate
}

/** 排序先从原位置移出再插入。向后拖时目标缝隙减少一格，原地拖放不产生撤销记录。 */
function moveBlock(blocks: StoreLayout, from: number, to: number): LayoutFrame | undefined {
  if (from === to || !blocks[from] || !blocks[to]) return
  const next = blocks.slice()
  next.splice(from, 1)
  next.splice(to, 0, blocks[from])
  return { blocks: next, selected: blocks[from].id }
}

/** 仅计算内容变化。未选中、越界、迟到的字段更新均保留原稿。 */
function changeLayout(current: LayoutFrame, action: LayoutAction): LayoutFrame | undefined {
  const { blocks, selected } = current
  const index = blocks.findIndex(block => block.id === selected)
  const item = blocks[index]
  if (action.kind === 'replace') return { blocks: action.blocks, selected: action.blocks[0]?.id }
  if (action.kind === 'move') {
    const from = blocks.findIndex(block => block.id === action.id)
    return moveBlock(blocks, from, from < action.at ? action.at - 1 : action.at)
  }
  const next = blocks.slice()
  if (action.kind === 'add') {
    const block = makeBlock(action.type, freeId(blocks), action.imageKey)
    if (!block) return
    next.splice(action.at ?? index + 1, 0, block)
    return { blocks: next, selected: block.id }
  }
  if (!item) return
  switch (action.kind) {
    case 'up': return moveBlock(blocks, index, index - 1)
    case 'down': return moveBlock(blocks, index, index + 1)
    case 'copy': {
      const id = freeId(blocks)
      next.splice(index + 1, 0, { ...item, id })
      return { blocks: next, selected: id }
    }
    case 'remove':
      next.splice(index, 1)
      return { blocks: next, selected: (next[index] ?? next[index - 1])?.id }
    case 'edit':
      if (action.block.id !== selected || action.block.type !== item.type) return
      next[index] = action.block
      return { blocks: next, selected }
  }
}

/** 编辑后通过共享迁移器深拷贝配置。拒绝不合法的整页，不截断、不悄悄丢块。 */
export function layoutReducer(state: LayoutHistory, action: LayoutAction): LayoutHistory {
  const { past, current, future } = state
  if (action.kind === 'undo') {
    const previous = past.at(-1)
    return previous ? { past: past.slice(0, -1), current: previous, future: [current, ...future] } : state
  }
  if (action.kind === 'redo') {
    const next = future[0]
    return next ? { past: [...past, current], current: next, future: future.slice(1) } : state
  }
  if (action.kind === 'select') {
    if (!current.blocks.some(block => block.id === action.id)) return state
    return { ...state, current: { blocks: current.blocks, selected: action.id } }
  }
  const changed = changeLayout(current, action)
  if (!changed) return state
  const blocks = migrateLayout(changed.blocks)
  if (!blocks || JSON.stringify(blocks) === JSON.stringify(current.blocks)) return state
  // 只让已迁移的副本进入 Immer。老快照按引用共享，超出栈容量时丢弃最早的一步。
  return produce(state, draft => {
    draft.past.push(current)
    if (draft.past.length > 50) draft.past.shift()
    draft.current = { ...changed, blocks }
    draft.future = []
  })
}
