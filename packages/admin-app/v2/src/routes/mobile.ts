/** 手机端入口只决定展示方式。可访问路由仍由本店权限过滤，不能用 URL 绕过。 */
export function isMobileEntry(hash: string) {
  return /^#\/mobile(?:\/|\?|$)/i.test(hash)
}

/** 固定区按单手操作的频次排序。专岗缺少这些入口时，补入其首个已获授权的工作区。 */
export function mobileAreas<T extends { key: string }>(visible: readonly T[]) {
  const primary: T[] = []
  for (const key of ['overview', 'products', 'orders', 'tickets']) {
    const area = visible.find(item => item.key === key)
    if (area) primary.push(area)
  }
  if (!primary.length && visible[0]) primary.push(visible[0])
  return primary
}
