/** 把召回原通知、两种渠道和实际处理分开展示，不把重试或系统通知当作人工联系。 */
import type { CareCreate, OrderCareResponse } from '@liteshop/shared-types'
import Button from '../../components/Button'
import { formatTime } from '../../utils/format'
import { careCopy as copy } from './copy'
import { retryAllowed } from './policy'

/** 外层持有表单和刷新状态，列表只传用户选中的原通知和操作。 */
interface CareHistoryProps {
  detail: OrderCareResponse
  disabled: boolean
  onStart: (draft: CareCreate) => void
}

/** 先索引处置结果，避免每条召回都重复遍历全部跟进记录。 */
export default function CareHistory({ detail, disabled, onStart }: CareHistoryProps) {
  const disposed = new Set(
    detail.records.filter((row) => row.outcome === 'DISPOSED').map((row) => row.noticeId),
  )
  return (
    <>
      <section className="section stack">
        <h3>{copy.events}</h3>
        {!detail.notices.length && <p className="muted">{copy.emptyEvents}</p>}
        {detail.notices.length > 0 && <p className="hint">{copy.simulation}</p>}
        {detail.notices.map((notice) => (
          <div key={notice.id} className="care-row">
            <div className="spread">
              <strong>{copy.event[notice.kind]}</strong>
              <span>{formatTime(notice.createdAt)}</span>
            </div>
            <p className="muted">
              {copy.noticeId} · {notice.id}
            </p>
            {notice.batchId && (
              <p>
                {copy.batch} · {notice.batchId}
              </p>
            )}
            <div className="row">
              <span>
                {copy.subscribe} · {copy.state[notice.subscriptionState]}
              </span>
              <span>
                {copy.sms} · {copy.state[notice.smsState]}
              </span>
            </div>
            {disposed.has(notice.id) ? (
              <strong>{copy.closed}</strong>
            ) : (
              <div className="row">
                {notice.kind === 'RECALL' && (
                  <Button
                    disabled={disabled}
                    onClick={() => onStart({ kind: 'FOLLOW_UP', noticeId: notice.id, note: '' })}
                  >
                    {copy.kind.FOLLOW_UP}
                  </Button>
                )}
                {retryAllowed(notice) && (
                  <Button
                    disabled={disabled}
                    onClick={() => onStart({ kind: 'RETRY', noticeId: notice.id, note: '' })}
                  >
                    {copy.kind.RETRY}
                  </Button>
                )}
              </div>
            )}
          </div>
        ))}
      </section>
      <section className="section stack">
        <h3>{copy.records}</h3>
        {!detail.records.length && <p className="muted">{copy.emptyRecords}</p>}
        {detail.records.map((record) => (
          <div className="care-row" key={record.id}>
            <div className="spread">
              <strong>{copy.kind[record.kind]}</strong>
              <span>{formatTime(record.createdAt)}</span>
            </div>
            {record.noticeId && (
              <p className="muted">
                {copy.noticeId} · {record.noticeId}
              </p>
            )}
            {record.outcome !== 'NOT_APPLICABLE' && (
              <strong>{copy.outcomes[record.outcome]}</strong>
            )}
            <p className="preserve">{record.note}</p>
            <p className="hint">
              {copy.actor} · {record.actorId}
            </p>
          </div>
        ))}
      </section>
    </>
  )
}
