/** 所有工作区只持久化独立的非敏感页容量，禁止写入筛选正文、账号与资源号。 */
/** 首项为默认页容量，最大值与后端分页上限一致。 */
export const PAGE_SIZES = [10, 20, 50, 100]
const KEY = 'liteshop:v2:operator:page-size'

/** 浏览器隐私模式可能禁止读取存储，未知值一律使用 10 条。 */
export function readPageSize() {
  try {
    const saved = Number(window.localStorage.getItem(KEY))
    return PAGE_SIZES.includes(saved) ? saved : 10
  } catch {
    return 10
  }
}

/** 无持久化权限时仍允许使用本次内存偏好，不影响筛选和翻页。 */
export function savePageSize(size: number) {
  if (!PAGE_SIZES.includes(size)) return
  try {
    window.localStorage.setItem(KEY, String(size))
  } catch {
    // 浏览器拒绝写入时由当前 useState 保持选择。
    return
  }
}

/** 只从预设枚举中选择，地址栏任意文本不能进入请求或显示标签。 */
export function safeFilter<Key extends string>(value: string | null, labels: Record<Key, string>) {
  return (Object.keys(labels) as Key[]).find(key => key === value)
}
