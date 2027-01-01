/** 本机素材清单与两家演示店同步。正式门店只校验标识格式，实际授权一律由服务端确认。 */
import type { ArtworkResponse, Department } from '@liteshop/shared-types'
import { uploadedKey } from '../../features/artworks/preview.ts'

// 保留商品页对既有调用方的导出，规则与装修图库共用。
export { previewSource, uploadedKey } from '../../features/artworks/preview.ts'

const examples = {
  DAILY: ['towel', 'bottle', 'mask', 'pouch'],
  PRIVATE: ['massage', 'ring'],
  OTC: ['vitamin', 'ointment', 'lozenge'],
} as const

/** 选图文案必须覆盖清单中每个本地编号，避免新增类目图片时直接把文件名显示给商家。 */
export type SampleArtworkKey = (typeof examples)[Department][number]

/** 仅演示构建中的两家样例店展示缩略图，切店或切类目必须重新计算。 */
export function artworkChoices(local: boolean, shop: string, department: Department) {
  if (!local || (shop !== 'qihe' && shop !== 'songyu')) return
  return examples[department]
}

/** 上传图须匹配从本店本类目图库选取的编号或原商品的当前引用。 */
export function acceptedArtwork(key: string, choices?: readonly string[], selected?: string) {
  if (uploadedKey(key)) return key === selected
  return /^[a-z][a-z0-9-]{0,63}$/.test(key) && (!choices || choices.includes(key))
}

/** 切店或切类后，旧选择即使编号格式正确也不能回填。 */
export function currentArtwork(
  shop: string, department: Department, selection?: { shop: string, item: ArtworkResponse },
) {
  if (selection?.shop === shop && selection.item.department === department && uploadedKey(selection.item.imageKey)) {
    return selection.item
  }
}
