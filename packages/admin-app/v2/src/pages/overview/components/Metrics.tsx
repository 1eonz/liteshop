/** 汇总指标按待办与累计数据分区，图标仅作导航识别，零值也如实展示。 */
import type { DashboardResponse } from '@liteshop/shared-types'
import { ArrowUpRight, Boxes, Headset, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { usePermission } from '../../../features/session/access'
import { formatPrice } from '../../../utils/format'
import { destinations } from '../../../routes/areas'
import { overviewCopy as copy } from '../copy'

/** 库存入口由工作台管理开关，组件只接收透明的汇总结果和事件。 */
interface MetricsProps {
  summary: DashboardResponse
  onStock: () => void
}

/** 金额单位由格式化工具从分转为元，不添加未提供的同比、环比或日趋势。 */
export default function Metrics({ summary, onStock }: MetricsProps) {
  const canOrder = usePermission('ORDERS')
  const canServe = usePermission('SERVICE')
  const canCatalog = usePermission('CATALOG')
  return (
    <>
      <div className="metrics">
        {canOrder && <Link to={destinations.orders} className="metric">
          <Truck aria-hidden />
          <span>{copy.waiting}<strong>{summary.pendingShipment}</strong></span>
          <ArrowUpRight aria-hidden />
        </Link>}
        {canServe && <Link to={destinations.tickets} className="metric">
          <Headset aria-hidden />
          <span>{copy.open}<strong>{summary.openTickets}</strong></span>
          <ArrowUpRight aria-hidden />
        </Link>}
        {canCatalog && <button type="button" className="metric" onClick={onStock} data-alert={summary.lowStock > 0}>
          <Boxes aria-hidden />
          <span>{copy.stock}<strong>{summary.lowStock}</strong></span>
          <ArrowUpRight aria-hidden />
        </button>}
      </div>
      <div className="totals">
        <span>{copy.countNote}</span>
        <span>{copy.amount} <strong className="amount">{formatPrice(summary.paidCents)}</strong></span>
        <span>{copy.orders} <strong>{summary.orderCount}</strong></span>
        <span>{copy.products} <strong>{summary.activeProducts}</strong></span>
        <details>
          <summary>{copy.scope}</summary>
          <p>{copy.scopeText}</p>
        </details>
      </div>
    </>
  )
}
