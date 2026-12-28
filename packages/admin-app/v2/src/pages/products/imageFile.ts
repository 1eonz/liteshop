/** 商品图只在选图窗口读取，先限制文件与像素再解码，避免浏览器为超大图片分配画布。 */
import type { ArtworkCreate, Department } from '@liteshop/shared-types'

const MAX_BYTES = 768 * 1024

/** 以未旋转的像素计算单边与总量，EXIF 旋转不改变判断结果。 */
export function validPixels(width: number, height: number) {
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width > 0 &&
    height > 0 &&
    width <= 4096 &&
    height <= 4096 &&
    width * height <= 8_388_608
  )
}

/** PNG 读取 IHDR，JPEG 跳过带长度的标记段，只接受常用基线、扩展和渐进式帧头。 */
export function validHeader(data: DataView, mime: string) {
  const length = data.byteLength
  if (length < 33 || length > MAX_BYTES) return false
  if (mime === 'image/png') {
    return (
      data.getUint32(0) === 0x89504e47 &&
      data.getUint32(4) === 0x0d0a1a0a &&
      data.getUint32(8) === 13 &&
      data.getUint32(12) === 0x49484452 &&
      validPixels(data.getUint32(16), data.getUint32(20))
    )
  }
  if (mime !== 'image/jpeg' || data.getUint16(0) !== 0xffd8) return false
  let offset = 2
  while (offset + 4 <= length && data.getUint8(offset) === 0xff) {
    const tag = data.getUint8(offset + 1)
    if (tag === 0xff) {
      offset++
      continue
    }
    const size = data.getUint16(offset + 2)
    if (size < 2 || offset + 2 + size > length || tag === 0xda || tag === 0xd9) return false
    if (tag >= 0xc0 && tag <= 0xc2) {
      return size >= 8 && validPixels(data.getUint16(offset + 7), data.getUint16(offset + 5))
    }
    offset += size + 2
  }
  return false
}

/** 仅对成功解码的有效文件生成裸 Base64。释放像素缓存后才组装请求，不生成外部 URL。 */
export async function prepareArtwork(
  file: File,
  department: Department,
): Promise<ArtworkCreate | undefined> {
  const mime = file.type
  if ((mime !== 'image/jpeg' && mime !== 'image/png') || !file.size || file.size > MAX_BYTES) return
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
