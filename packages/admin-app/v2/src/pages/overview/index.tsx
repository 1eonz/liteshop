/** 工作台分别读取统计、待发货队列和工单预览，任一区失败均可独立恢复。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import type { TicketResponse } from '@liteshop/shared-types'
import EmptyState from '../../components/EmptyState'
import LoadBoundary from '../../components/LoadBoundary'
import PageHeader from '../../components/PageHeader'
import OrderDialog from '../../features/orders/OrderDialog'
import OrderTable from '../../features/orders/OrderTable'
import { orderCopy } from '../../features/orders/copy'
import TicketDialog from '../../features/tickets/TicketDialog'
import TicketTable from '../../features/tickets/TicketTable'
import { ticketCopy } from '../../features/tickets/copy'
import { common } from '../../i18n/common'
import { destinations } from '../../routes/areas'
import { operationsService } from '../../services/operations'
import { ticketService } from '../../services/tickets'
import LowStockDialog from './components/LowStockDialog'
import Metrics from './components/Metrics'
import { overviewCopy as copy } from './copy'
import { PREVIEW_SIZE, waitingOrders } from './queues'
import './overview.css'

/** 打开详情只在内存保存资源引用，离开页面统一释放。 */
export default function OverviewPage() {
  const [orderId, setOrderId] = useState<string>()
  const [ticket, setTicket] = useState<Pick<TicketResponse, 'id' | 'orderId'>>()
  const [stockVisible, setStockVisible] = useState(false)
  const summary = useQuery({ queryKey: ['summary'], queryFn: operationsService.summary })
  const orders = useQuery({ queryKey: ['orders', 'waiting'], queryFn: ({ signal }) => waitingOrders(signal) })
  const tickets = useQuery({
    queryKey: ['tickets', 'waiting'],
    queryFn: () => ticketService.list({ status: 'OPEN', page: 1, size: PREVIEW_SIZE }),
  })

  /** 用户手动刷新三个区域，保留每个区域独立的成败信息。 */
  function refresh() {
    void summary.refetch()
    void orders.refetch()
    void tickets.refetch()
  }

  return (
    <>
      <PageHeader title={common.routes.overview} description={copy.intro} onRefresh={refresh}
        refreshing={summary.isFetching || orders.isFetching || tickets.isFetching} />
      <section className="surface">
        <LoadBoundary query={summary}>{result => (
          <Metrics summary={result} onStock={() => setStockVisible(true)} />
        )}</LoadBoundary>
      </section>
      <div className="queues">
        <section className="surface">
          <header className="toolbar">
            <div><h2>{copy.waiting}</h2><p className="muted">{copy.waitingHint}</p></div>
            <Link className="text-link" to={destinations.orders}>{copy.allPaid}<ChevronRight aria-hidden /></Link>
          </header>
          <LoadBoundary query={orders}>{rows => rows.length
            ? <OrderTable orders={rows} compact onOpen={setOrderId} />
            : <EmptyState title={orderCopy.pendingEmpty} />}</LoadBoundary>
        </section>
        <section className="surface">
          <header className="toolbar">
            <div><h2>{copy.open}</h2><p className="muted">{copy.openHint}</p></div>
            <Link className="text-link" to={destinations.tickets}>{copy.allTickets}<ChevronRight aria-hidden /></Link>
          </header>
          <LoadBoundary query={tickets}>{result => result.list.length
            ? <TicketTable tickets={result.list} compact onOpen={({ id, orderId }) => setTicket({ id, orderId })} />
            : <EmptyState title={ticketCopy.pendingEmpty} />}</LoadBoundary>
        </section>
      </div>
      {stockVisible && <LowStockDialog onClose={() => setStockVisible(false)} />}
      {orderId && <OrderDialog orderId={orderId} onClose={() => setOrderId(undefined)} />}
      {ticket && <TicketDialog ticket={ticket} onClose={() => setTicket(undefined)} />}
    </>
  )
}
