/** 商品上传和限时预览共用图片字节与像素边界。此处不保存图像，不创建外部地址。 */
// 统一的商品原图上限，限时码及缩略图还要在解码前按各自更低的上限检查。
export const MAX_UPLOAD_BYTES = 768 * 1024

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
  if (length < 33 || length > MAX_UPLOAD_BYTES) return false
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

/** 仅解码有首尾标记的标准 JPEG Base64，拒绝超限、非规范填充、外部地址及其他编码。 */
export function decodeJpeg(data: string, maxBytes: number) {
  // 先限编码长度再解码，避免为远超上限的内容分配二进制副本。
  if (typeof data !== 'string' || data.length > Math.ceil(maxBytes / 3) * 4 || data.length % 4
    || !/^\/9j\/[a-zA-Z\d+/]*={0,2}$/.test(data)) return
  const bytes = atob(data)
  if (bytes.length > maxBytes || !bytes.endsWith('\xff\xd9') || btoa(bytes) !== data) return
  return bytes
}
