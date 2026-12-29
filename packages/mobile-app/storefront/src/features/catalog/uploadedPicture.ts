/** 供目录与商城首页校验服务端的规范化图片。纯函数不读取当前门店状态，也不持有图片缓存。 */
// 服务端已核验并重编码像素。小程序无须依赖浏览器的 atob，也不必把整张图再复制成字节数组。
const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const MAX_JPEG_CHARACTERS = 32768;

/** 只接受标准 Base64、JPEG 起始 FF D8 FF 与结束 FF D9。合法标记但像素损坏时由图片控件给出占位。 */
export function uploadedPicture(data?: string) {
  if (typeof data !== 'string' || data.length > MAX_JPEG_CHARACTERS || data.length % 4
    || !/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(data)) return;
  // 每个等号对应末尾两个零填充位。最后四个有效字符携带 24 位，足够同时核对结束标记和填充。
  const end = data.replace(/=+$/, '');
  const paddingBits = (data.length - end.length) * 2;
  let suffix = 0;
  for (const character of end.slice(-4)) suffix = (suffix << 6) | BASE64_ALPHABET.indexOf(character);
  const mask = (1 << (16 + paddingBits)) - 1;
  if ((suffix & mask) !== (0xffd9 << paddingBits)) return;
  return 'data:image/jpeg;base64,' + data;
}
