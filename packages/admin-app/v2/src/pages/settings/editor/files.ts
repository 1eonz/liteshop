/** 只处理用户主动选择的 JSON。读前限制字节数，拒绝未识别的配置和任意外部引用。 */
import { migrateLayout } from '@liteshop/shared-types/layout'
import type { StoreLayout } from '@liteshop/shared-types/layout'

/** 20 个合法组件即使以缩进格式保存也远小于 64 KiB，避免在主线程解析过大的输入。 */
const MAX_FILE_BYTES = 64 * 1024

/** 读取失败和格式不符分别反馈，调用方在用户确认前不覆盖原有布局。 */
export function readLayoutFile(file: Blob) {
  if (file.size > MAX_FILE_BYTES) return Promise.resolve('tooLarge' as const)
  return file.text().then(text => {
    try {
      const parsed: unknown = JSON.parse(text)
      return migrateLayout(parsed) ?? 'invalid' as const
    } catch {
      return 'invalid' as const
    }
  }, () => 'unreadable' as const)
}

/** 下载内容仅包含组件数组。浏览器发起下载后延迟回收临时地址，不把请求下载当成本地写盘成功。 */
export function downloadLayout(blocks: StoreLayout) {
  const file = new Blob([JSON.stringify(blocks, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  const address = URL.createObjectURL(file)
  try {
    link.href = address
    link.download = 'store-home.json'
    link.click()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(address), 1000)
  }
}
