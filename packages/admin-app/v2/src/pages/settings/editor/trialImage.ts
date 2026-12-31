/** 限时预览图片只来自本店当前授权，严格检查图像协议和原始截止时刻。 */
import type { PreviewImageResponse } from '@liteshop/shared-types'
import { decodeJpeg, validHeader } from '../../../utils/imageHeader.ts'

// 微信小程序码与普通商品缩略图上限不同。以解码后的字节数核对 512 KiB 边界。
const MAX_CODE_BYTES = 512 * 1024

/** 校验失败或过期时不返回图片。调用者须使用原场景码的绝对时间，不能依取图回包续期。 */
export function trialImage(image: PreviewImageResponse, expiresAt: string, nowMs = Date.now()) {
  const deadline = Date.parse(expiresAt)
  if (!(deadline > nowMs) || Date.parse(image.expiresAt) !== deadline) return
  const bytes = decodeJpeg(image.imageData, MAX_CODE_BYTES)
  if (!bytes) return
  const buffer = Uint8Array.from(bytes, char => char.charCodeAt(0))
  if (!validHeader(new DataView(buffer.buffer), 'image/jpeg')) return
  return 'data:image/jpeg;base64,' + image.imageData
}
