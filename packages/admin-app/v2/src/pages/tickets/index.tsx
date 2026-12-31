/** 服务工作区只协调分页、状态筛选和工单入口，不从分页数据推断整单退款资格。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Button from '../../components/Button'
import type { TicketResponse } from '@liteshop/shared-types'
import EmptyState from '../../components/EmptyState'
import LoadBoundary from '../../components/LoadBoundary'
import PageHeader from '../../components/PageHeader'
import Pagination from '../../components/Pagination'
import TicketDialog from '../../features/tickets/TicketDialog'
import TicketTable from '../../features/tickets/TicketTable'
import { ticketCopy as copy } from '../../features/tickets/copy'
import usePagination, { useFilter } from '../../hooks/usePagination'
import { common } from '../../i18n/common'
import { ticketName } from '../../i18n/status'
import { ticketService } from '../../services/tickets'

/** 选中工单只保留关联引用，顾客正文不会进入地址栏。 */
export default function TicketsPage() {
  const paging = usePagination()
  const { page, size } = paging
  const { selected: status, select } = useFilter('status', ticketName)
  const [ticket, setTicket] = useState<Pick<TicketResponse, 'id' | 'orderId'>>()
  const query = useQuery({
    queryKey: ['tickets', status, page, size],
    queryFn: () => ticketService.list({ status, page, size }),
  })

  return (
    <>
      <PageHeader title={common.routes.tickets} description={copy.intro}
        refreshing={query.isFetching} onRefresh={() => void query.refetch({ cancelRefetch: false })} />
      <section className="surface">
        <div className="toolbar">
          <label className="row">{copy.status}
            <select value={status ?? ''} onChange={event => {
              paging.setPage(1)
              select(event.target.value)
            }}>
              <option value="">{common.selectAll}</option>
              {Object.entries(ticketName).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>
        <LoadBoundary query={query}>{result => (
          <>
            {result.list.length ? (
              <TicketTable tickets={result.list} onOpen={({ id, orderId }) => setTicket({ id, orderId })} />
            ) : <EmptyState title={result.total ? common.overflow : copy.empty}>
                {/* 当前状态已无记录时一次恢复全部；越界但仍有记录时沿用分页器保留原状态。 */}
                {!result.total && status && <Button onClick={() => {
                  paging.setPage(1)
                  select('')
                }}>{common.clearFilters}</Button>}
              </EmptyState>}
            <Pagination total={result.total} paging={paging} />
          </>
        )}</LoadBoundary>
      </section>
      {ticket && <TicketDialog ticket={ticket} onClose={() => setTicket(undefined)} />}
    </>
  )
}
