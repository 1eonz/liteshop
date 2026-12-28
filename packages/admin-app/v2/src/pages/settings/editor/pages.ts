/** 装修请求只看当前门店的版本与页面标识。内容比较基于共享迁移后的稳定字段顺序。 */
import type { StoreLayout, StorePagesResponse, StorePagesUpdate } from '@liteshop/shared-types'

/** 页面名只用于后台选择，拒绝网址、标记和空名；最终规则由服务端复核。 */
export function validPageName(name: string) {
  const trimmed = name.trim()
  return !!trimmed && Array.from(trimmed).length <= 32
    && !/[<>]|(?:https?|ftp|javascript|data|mailto|file|wxfile)\s*:|\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|cn|org|io)\b/i.test(trimmed)
}

/** 导入、撤销和模板切换都比较实际配置，不能只用历史长度判断是否需要保存。 */
export function sameLayout(left: StoreLayout | undefined, right: StoreLayout | undefined) {
  return JSON.stringify(left) === JSON.stringify(right)
}

/** 创建时不带页面号，保存必须带原页号，动作之外的字段不发送。 */
export function saveBody(revision: number, pageId: number | undefined, name: string, components: StoreLayout): StorePagesUpdate {
  const content = { revision, name: name.trim(), components }
  return pageId ? { ...content, pageId, action: 'SAVE' } : { ...content, action: 'CREATE' }
}

/** 同一请求重试会返回最新状态。版本跨越或结果不符时保留本地内容，不能误报原动作已经生效。 */
export function matchesReceipt(before: StorePagesResponse, body: StorePagesUpdate, after: StorePagesResponse) {
  if (body.revision !== before.revision || after.revision !== body.revision + 1) return false
  const pageId = body.action === 'CREATE' ? after.revision : body.pageId
  const page = after.pages.find(item => item.pageId === pageId)
  const home = after.published
  switch (body.action) {
    case 'CREATE':
    case 'SAVE':
      return !!page && page.name === body.name && sameLayout(page.components, body.components)
    case 'DELETE':
      return !page && before.pages.some(item => item.pageId === pageId)
    case 'PUBLISH':
      return !!home && home.revision === after.revision && home.pageId === pageId && !!page
        && sameLayout(home.components, before.pages.find(item => item.pageId === pageId)?.components)
    case 'RESTORE':
      return !!home && !!before.previous && home.revision === after.revision && home.pageId === before.previous.pageId
        && sameLayout(home.components, before.previous.components)
    case 'WITHDRAW':
      return !home && !!before.published && after.previous?.revision === before.published.revision
  }
}
