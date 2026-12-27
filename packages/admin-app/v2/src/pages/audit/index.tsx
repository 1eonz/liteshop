/** 操作记录只使用已脱敏的审计接口。不会通过资源号追加加载顾客、账号或工单内容。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Copy } from 'lucide-react'
import Button from '../../components/Button'
import LoadBoundary from '../../components/LoadBoundary'
import EmptyState from '../../components/EmptyState'
import Notice from '../../components/Notice'
import PageHeader from '../../components/PageHeader'
import Pagination from '../../components/Pagination'
import Table from '../../components/Table'
import usePagination from '../../hooks/usePagination'
import { common } from '../../i18n/common'
import { operationsService } from '../../services/operations'
import { formatTime } from '../../utils/format'
import { auditCopy as copy, auditLabels } from './copy'

/** 复制仅响应用户点击，浏览器未授权时给出手动选择兜底。 */
export default function AuditPage() {
  const paging = usePagination()
  const { page, size } = paging
  const [copied, setCopied] = useState<string>()
  const [failed, setFailed] = useState(false)
  const audit = useQuery({
    queryKey: ['audit', page, size],
    queryFn: () => operationsService.audit({ page, size }),
  })

  /** 只向系统剪贴板写入当前可见的请求号。 */
  function copyRequest(id: string) {
    setCopied(undefined)
    setFailed(false)
    if (!navigator.clipboard?.writeText) {
      setFailed(true)
      return
    }
    void navigator.clipboard.writeText(id).then(() => setCopied(id), () => setFailed(true))
  }

  return (
    <>
      <PageHeader title={common.routes.audit} description={copy.intro}
        refreshing={audit.isFetching} onRefresh={() => void audit.refetch()} />
      <div className="surface">
        {failed && <Notice tone="risk">{copy.failed}</Notice>}
        {copied && <span className="sr-only" role="status">{copy.copied}</span>}
        <LoadBoundary query={audit}>{result => (
          <>
            {!result.list.length ? <EmptyState title={result.total ? common.overflow : copy.empty} /> : (
              <Table label={common.routes.audit}>
                <thead><tr>
                  <th>{common.time}</th><th>{copy.operator}</th><th>{copy.action}</th><th>{copy.change}</th><th>{copy.resource}</th><th>{common.requestId}</th>
                </tr></thead>
                <tbody>{result.list.map(entry => (
                  <tr key={entry.id}>
                    <td className="numeric">{formatTime(entry.createdAt)}</td>
                    <td>{entry.operator || common.noValue}</td>
                    <td>
                      <span>{auditLabels.get(entry.action) ?? entry.action}</span>
                      {auditLabels.has(entry.action) && <p className="muted">{entry.action}</p>}
                    </td>
                    <td>{entry.change || common.noValue}</td>
                    <td className="numeric">{entry.resourceId}</td>
                    <td>
                      <div className="row">
                        <span className="numeric select-all">{entry.requestId}</span>
                        <Button className="icon-button" variant="text" aria-label={copy.clipboard}
                          onClick={() => copyRequest(entry.requestId)}>
                          {copied === entry.requestId ? <Check aria-hidden /> : <Copy aria-hidden />}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}</tbody>
              </Table>
            )}
            <Pagination total={result.total} paging={paging} />
          </>
        )}</LoadBoundary>
      </div>
    </>
  )
}
