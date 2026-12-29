/** 本店按东八区日切核对本地收退款与渠道标准行，不向浏览器传递渠道凭据。 */
import { useContext, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import LoadBoundary from '../../components/LoadBoundary'
import Notice from '../../components/Notice'
import PageHeader from '../../components/PageHeader'
import Pagination from '../../components/Pagination'
import Table from '../../components/Table'
import { AccessContext } from '../../features/session/access'
import usePagination from '../../hooks/usePagination'
import { common } from '../../i18n/common'
import { fundService } from '../../services/funds'
import { businessDate } from '../../utils/businessTime'
import { formatPrice, formatTime } from '../../utils/format'
import StatementDialog from './components/StatementDialog'
import StatementResult from './components/StatementResult'
import { copy, fundKindName } from './copy'
import { ChartNoAxesCombined } from 'lucide-react'
import ProfitDialog from './components/ProfitDialog'
import { profitCopy } from './profit'

/** 本地流水与最近复查结果独立查询，未核对、已匹配和读取失败分开呈现。 */
export default function FundsPage() {
  const [day, setDay] = useState(() => businessDate())
  const [open, setOpen] = useState(false)
  const [profit, setProfit] = useState(false)
  const [saved, setSaved] = useState(false)
  const access = useContext(AccessContext)
  const client = useQueryClient()
  const paging = usePagination()
  const params = { day, page: paging.page, size: paging.size }
  const books = useQuery({ queryKey: ['funds', params], queryFn: () => fundService.list(params) })
  const key = ['statement', day]
  const result = useQuery({ queryKey: key, queryFn: () => fundService.latest(day) })

  /** 无论上一次是否存在对账单，刷新均要独立核对两份记录。 */
  function refresh() {
    setSaved(false)
    void books.refetch()
    void result.refetch()
  }

  return (
    <>
      <PageHeader title={common.routes.funds} description={copy.intro} onRefresh={refresh}
        refreshing={books.isFetching || result.isFetching} />
      <div className="stack">
        <section className="surface padded stack">
          <div className="spread">
            <label className="field">{copy.day}
              <input type="date" value={day} min="0002-01-01" max={businessDate()} onChange={event => {
                if (!event.target.validity.valid || !event.target.value) return
                setDay(event.target.value)
                setSaved(false)
                paging.setPage(1)
              }} />
            </label>
            <Button variant="primary" disabled={!books.isSuccess || result.isFetching} onClick={() => setOpen(true)}>
              {copy.upload}
            </Button>
            <Button onClick={() => setProfit(true)}><ChartNoAxesCombined aria-hidden />{profitCopy.open}</Button>
          </div>
          {saved && <Notice tone="success">{copy.saved}</Notice>}
          <h2>{copy.latest}</h2>
          <LoadBoundary query={result}>{data =>
            <StatementResult key={data?.id ?? day} value={data} />
          }</LoadBoundary>
        </section>
        <section className="surface">
          <h2 className="toolbar">{copy.book}</h2>
          <LoadBoundary query={books}>{data => <>
            {data.list.length ? <Table label={copy.book}>
              <thead><tr><th>{common.time}</th><th>{copy.kind}</th><th>{copy.ref}</th><th>{copy.channelId}</th>
                <th>{copy.amount}</th><th>{copy.status}</th><th>{copy.order}</th></tr></thead>
              <tbody>{data.list.map(row => <tr key={row.kind + row.channelId}>
                <td>{formatTime(row.recordedAt)}</td><td>{fundKindName[row.kind]}</td>
                <td className="select-all">{row.reference}</td><td className="select-all">{row.channelId}</td>
                <td>{formatPrice(row.amountCents)}</td>
                <td>{row.needsReview ? copy.review : copy.confirmed}</td>
                <td className="select-all">{row.orderId}</td>
              </tr>)}</tbody>
            </Table> : <EmptyState title={data.total ? common.overflow : copy.empty} />}
            <Pagination paging={paging} total={data.total} />
          </>}</LoadBoundary>
        </section>
      </div>
      {profit && <ProfitDialog day={day} onClose={() => setProfit(false)} />}
      {open && access && <StatementDialog day={day} shop={access.shop} onClose={() => setOpen(false)}
        onSaved={response => {
          setOpen(false)
          setSaved(true)
          client.setQueryData(key, response)
          void books.refetch()
        }} />}
    </>
  )
}
