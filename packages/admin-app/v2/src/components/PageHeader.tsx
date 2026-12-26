/** 页面统一标题及手动刷新，统计口径或业务限制由调用方传入。 */
import { RefreshCw } from 'lucide-react'
import { common } from '../i18n/common'
import Button from './Button'

/** 正在读取时禁用重复刷新，避免多个响应竞争。 */
interface PageHeaderProps {
  title: string
  description: string
  refreshing: boolean
  onRefresh: () => void
}

/** 主标题在页面内只出现一次，按钮始终保留文字提示。 */
export default function PageHeader(props: PageHeaderProps) {
  const { title, description, refreshing, onRefresh } = props
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      <Button onClick={onRefresh} disabled={refreshing}>
        <RefreshCw aria-hidden className={refreshing ? 'spin' : undefined} />
        {refreshing ? common.refreshing : common.refresh}
      </Button>
    </div>
  )
}
