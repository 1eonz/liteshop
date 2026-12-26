/** 空数据统一提供轻量线描提示，筛选或越界时由页面给出可用的恢复操作。 */
import type { ReactNode } from 'react'
import { Inbox } from 'lucide-react'

/** 标题说明没有哪类记录，按钮等恢复入口由实际场景决定。 */
interface EmptyStateProps {
  title: string
  children?: ReactNode
}

/** 通过文本报告结果，不用装饰图标传达业务语义。 */
export default function EmptyState({ title, children }: EmptyStateProps) {
  return (
    <div className="empty-state" role="status">
      <Inbox aria-hidden strokeWidth={1.4} />
      <p>{title}</p>
      {children}
    </div>
  )
}
