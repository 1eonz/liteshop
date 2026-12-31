/** 商品图只在选图窗口读取，先限制文件与像素再解码，避免浏览器为超大图片分配画布。 */
import type { ArtworkCreate, Department } from '@liteshop/shared-types'
import { MAX_UPLOAD_BYTES, validHeader, validPixels } from '../../utils/imageHeader.ts'

// 保留商品页原有校验导出，上传和限时码使用同一套图片帧头规则。
export { validHeader, validPixels } from '../../utils/imageHeader.ts'

/** 仅对成功解码的有效文件生成裸 Base64。释放像素缓存后才组装请求，不生成外部 URL。 */
export async function prepareArtwork(
  file: File,
  department: Department,
): Promise<ArtworkCreate | undefined> {
  const mime = file.type
  if ((mime !== 'image/jpeg' && mime !== 'image/png') || !file.size || file.size > MAX_UPLOAD_BYTES) return
  const buffer = await file.arrayBuffer()
  if (!validHeader(new DataView(buffer), mime)) return
  const bitmap = await createImageBitmap(file)
  try {
    if (!validPixels(bitmap.width, bitmap.height)) return
  } finally {
    bitmap.close()
  }
  // 按小段转成二进制字符串，避免大文件一次性展开触发参数个数限制。
  const bytes = new Uint8Array(buffer)
  const chunks = []
  for (let start = 0; start < bytes.length; start += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(start, start + 8192)))
  }
  return { department, mime, content: btoa(chunks.join('')) }
}
