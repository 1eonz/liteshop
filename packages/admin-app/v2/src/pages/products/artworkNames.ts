/** 仅供本机选图分块使用的中文图名，对照演示商品和图片内容。正式入口不导入本文件。 */
import type { SampleArtworkKey } from './artwork'

/** 只作选图说明。保存和复核仍使用原始编号，以免显示名称变化后改变商品引用。 */
export const sampleArtworkNames = {
  towel: '洁面巾', bottle: '净手液', mask: '蒸汽眼罩', pouch: '收纳包',
  massage: '温感按摩器', ring: '亲密环',
  vitamin: '维生素片', ointment: '外用软膏', lozenge: '润喉含片',
} as const satisfies Record<SampleArtworkKey, string>
