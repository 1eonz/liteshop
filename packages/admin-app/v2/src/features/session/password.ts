/** 新口令长度按 Unicode 字符数做下限判断，按实际 UTF-8 字节数核对 bcrypt 上限。 */
export function validPassword(value: string) {
  return value.trim().length > 0 && !value.includes('\0') && Array.from(value).length >= 12
    && new TextEncoder().encode(value).length <= 72
}
