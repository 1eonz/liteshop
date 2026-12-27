/** 最近一次完整账单比较。单侧缺失显示空值，不能折算为零金额。 */
import type { StatementResponse } from '@liteshop/shared-types'
import Pagination from '../../../components/Pagination'
import Table from '../../../components/Table'
import usePagination from '../../../hooks/usePagination'
import { common } from '../../../i18n/common'
import { formatPrice, formatTime } from '../../../utils/format'
import { copy, fundKindName, reasonName } from '../copy'

/** 只按本轮快照显示核对依据；后续入账需要重新核对。 */
interface StatementResultProps {
  value: StatementResponse | null
}

/** 差异最多可达双侧总笔数，按页渲染避免一次加入上万表格行。 */
export default function StatementResult({ value }: StatementResultProps) {
  const paging = usePagination()
  const start = (paging.page - 1) * paging.size
  if (!value) return <p className="muted">{copy.missing}</p>
  return (
    <>
      <div className="spread"><p>{copy.result} {value.id}</p><time>{formatTime(value.createdAt)}</time></div>
      <div className="row">
        <span>{copy.localCount} {value.localCount}</span><span>{copy.channelCount} {value.channelCount}</span>
        <span>{copy.matched} {value.matched}</span><strong>{copy.differences} {value.differences.length}</strong>
      </div>
      {value.differences.length ? <>
        <Table label={copy.differences}>
          <thead><tr>
            <th>{copy.kind}</th><th>{copy.ref}</th><th>{copy.reason}</th>
            <th>{copy.localAmount}</th><th>{copy.channelAmount}</th>
          </tr></thead>
          <tbody>{value.differences.slice(start, start + paging.size).map((item, index) =>
            <tr key={start + index}>
              <td>{fundKindName[item.kind]}</td><td>{item.reference}</td><td>{reasonName[item.reason]}</td>
              <td>{item.localCents === null ? common.noValue : formatPrice(item.localCents)}</td>
              <td>{item.channelCents === null ? common.noValue : formatPrice(item.channelCents)}</td>
            </tr>)}</tbody>
        </Table>
        <Pagination paging={paging} total={value.differences.length} />
      </> : <p className="accent">{copy.clean}</p>}
    </>
  )
}
