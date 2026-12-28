/** 本机素材清单与两家演示店同步。正式门店只校验标识格式，实际授权一律由服务端确认。 */
import type { Department } from '@liteshop/shared-types'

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

/** 有本机清单时还要匹配相应监管类目，防止以其他类目的素材提交草稿。 */
export function acceptedArtwork(key: string, choices?: readonly string[]) {
  return /^[a-z][a-z0-9-]{0,63}$/.test(key) && (!choices || choices.includes(key))
}
