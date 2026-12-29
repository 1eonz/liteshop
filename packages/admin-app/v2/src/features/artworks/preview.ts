/** 商品和装修图库共用的图片校验。门店范围与可见类目由调用场景另行确认。 */

/** 上传图与随包素材使用互斥的命名空间，不能把外链或路径当作上传图。 */
export function uploadedKey(key: string) {
  return /^img_[0-9a-f]{32}$/.test(key)
}

/** 服务端只返回小型、重新编码的 JPEG。限制字符集、长度、文件标记与标准填充。 */
export function previewSource(imageKey: string, data?: string) {
  if (!uploadedKey(imageKey) || !data || data.length > 32768 || data.length % 4
    || !/^\/9j\/[a-zA-Z\d+/]*={0,2}$/.test(data)) return
  const bytes = atob(data)
  if (!bytes.endsWith('\xff\xd9') || btoa(bytes) !== data) return
  return 'data:image/jpeg;base64,' + data
}
