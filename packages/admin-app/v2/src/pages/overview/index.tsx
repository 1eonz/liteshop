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
import { usePermission } from '../../features/session/access'
import { common } from '../../i18n/common'
import { destinations } from '../../routes/areas'
import { operationsService } from '../../services/operations'
import { orderService } from '../../services/orders'
import { ticketService } from '../../services/tickets'
import LowStockDialog from './components/LowStockDialog'
import SalesReport from './components/SalesReport'
import Metrics from './components/Metrics'
import { overviewCopy as copy } from './copy'
import { PREVIEW_SIZE, waitingOrders } from './queues'
import './overview.css'

/** 打开详情只在内存保存资源引用，离开页面统一释放。 */
export default function OverviewPage() {
  const [orderId, setOrderId] = useState<string>()
  const [ticket, setTicket] = useState<Pick<TicketResponse, 'id' | 'orderId'>>()
  const [stockVisible, setStockVisible] = useState(false)
  const canOrder = usePermission('ORDERS')
  const canServe = usePermission('SERVICE')
  const canCatalog = usePermission('CATALOG')
  const report = useQuery({ queryKey: ['report'], queryFn: operationsService.report })
  const summary = useQuery({ queryKey: ['summary'], queryFn: operationsService.summary })
  // 即使连续出现退款单也只拉取一页，避免工作台按订单历史长度串行查询。
  const orders = useQuery({
    enabled: canOrder, queryKey: ['orders', 'waiting'],
    queryFn: () => orderService.list({ status: 'PAID', page: 1, size: 20 })
      .then(result => waitingOrders(result.list, result.total)),
  })
  const tickets = useQuery({
    enabled: canServe, queryKey: ['tickets', 'waiting'],
    queryFn: () => ticketService.list({ status: 'OPEN', page: 1, size: PREVIEW_SIZE }),
  })

  /** 用户手动刷新各区域，保留每个区域独立的成败信息。 */
  function refresh() {
    void report.refetch()
    void summary.refetch()
    if (canOrder) void orders.refetch()
    if (canServe) void tickets.refetch()
  }

  return (
    <>
      <PageHeader title={common.routes.overview} description={copy.intro} onRefresh={refresh}
        refreshing={report.isFetching || summary.isFetching || orders.isFetching || tickets.isFetching} />
      <section className="surface">
        <LoadBoundary query={summary}>{result => (
          <Metrics summary={result} onStock={() => setStockVisible(true)} />
        )}</LoadBoundary>
      </section>
      <div className="queues">
        {canOrder && <section className="surface">
          <header className="toolbar">
            <h2>{copy.waiting}</h2>
            <Link className="text-link" to={destinations.orders}>{copy.allPaid}<ChevronRight aria-hidden /></Link>
            <p className="muted">{copy.waitingHint}</p>
          </header>
          <LoadBoundary query={orders}>{({ rows, more }) => rows.length
            ? <OrderTable orders={rows} compact onOpen={setOrderId} />
            : <EmptyState title={more ? copy.morePaid : orderCopy.pendingEmpty} />}</LoadBoundary>
        </section>}
        {canServe && <section className="surface">
          <header className="toolbar">
            <h2>{copy.open}</h2>
            <Link className="text-link" to={destinations.tickets}>{copy.allTickets}<ChevronRight aria-hidden /></Link>
            <p className="muted">{copy.openHint}</p>
          </header>
          <LoadBoundary query={tickets}>{result => result.list.length
            ? <TicketTable tickets={result.list} compact onOpen={({ id, orderId }) => setTicket({ id, orderId })} />
            : <EmptyState title={ticketCopy.pendingEmpty} />}</LoadBoundary>
        </section>}
      </div>
      <LoadBoundary query={report}>{data => <SalesReport report={data} />}</LoadBoundary>
      {canCatalog && stockVisible && <LowStockDialog onClose={() => setStockVisible(false)} />}
      {canOrder && orderId && <OrderDialog orderId={orderId} onClose={() => setOrderId(undefined)} />}
      {canOrder && canServe && ticket && <TicketDialog ticket={ticket} onClose={() => setTicket(undefined)} />}
    </>
  )
}
