/** 本机素材清单与两家演示店同步。正式门店只校验标识格式，实际授权一律由服务端确认。 */
import type { ArtworkResponse, Department } from '@liteshop/shared-types'

const examples = {
  DAILY: ['towel', 'bottle', 'mask', 'pouch'],
  PRIVATE: ['massage', 'ring'],
  OTC: ['vitamin', 'ointment', 'lozenge'],
} as const

/** 仅演示构建中的两家样例店展示缩略图，切店或切类目必须重新计算。 */
export function artworkChoices(local: boolean, shop: string, department: Department) {
  if (!local || (shop !== 'qihe' && shop !== 'songyu')) return
  return examples[department]
}

/** 上传图与随包素材使用互斥的命名空间，不能把外链或路径当作上传图。 */
export function uploadedKey(key: string) {
  return /^img_[0-9a-f]{32}$/.test(key)
}

/** 上传图须匹配从本店本类目图库选取的编号或原商品的当前引用。 */
export function acceptedArtwork(key: string, choices?: readonly string[], selected?: string) {
  if (uploadedKey(key)) return key === selected
  return /^[a-z][a-z0-9-]{0,63}$/.test(key) && (!choices || choices.includes(key))
}

/** 服务端只返回小型、重新编码的 JPEG。限制字符集、长度、文件标记与标准填充。 */
export function previewSource(imageKey: string, data?: string) {
  if (!uploadedKey(imageKey) || !data || data.length > 32768 || data.length % 4
    || !/^\/9j\/[a-zA-Z\d+/]*={0,2}$/.test(data)) return
  const bytes = atob(data)
  if (!bytes.endsWith('\xff\xd9') || btoa(bytes) !== data) return
  return 'data:image/jpeg;base64,' + data
}

/** 切店或切类后，旧选择即使编号格式正确也不能回填。 */
export function currentArtwork(
  shop: string, department: Department, selection?: { shop: string, item: ArtworkResponse },
) {
  if (selection?.shop === shop && selection.item.department === department && uploadedKey(selection.item.imageKey)) {
    return selection.item
  }
}
