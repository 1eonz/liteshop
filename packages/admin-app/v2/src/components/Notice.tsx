/** 就近保留成功、风险与失败说明。错误仅采用传输层筛选过的公开消息。 */
import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import { common } from '../i18n/common'
import { RequestError } from '../services/http/protocol'

/** children 可补充恢复方法，错误不会自动消失或只靠颜色提醒。 */
interface NoticeProps {
  children?: ReactNode
  tone?: 'success' | 'info' | 'risk'
  error?: Error | null
}

/** 未提供内容时不占空间，提交后保留请求标识方便在操作记录中核对。 */
export default function Notice({ children, tone = 'info', error }: NoticeProps) {
  const risk = Boolean(error) || tone === 'risk'
  const Symbol = risk ? CircleAlert : tone === 'success' ? CircleCheck : Info
  if (!children && !error) return null
  return (
    <div className="notice" data-risk={risk} role={risk ? 'alert' : 'status'}>
      <Symbol aria-hidden />
      <div>
        {error && <p>{error instanceof RequestError ? error.message : common.offline}</p>}
        {children}
        {error instanceof RequestError && error.requestId && (
          <p className="caption">{common.requestId} {error.requestId}</p>
        )}
      </div>
    </div>
  )
}
