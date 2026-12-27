/** 使用后端七日趋势和原单排行。条形长度只用于比较，同一行保留精确金额与件数。 */
import type { ReportResponse } from '@liteshop/shared-types'
import EmptyState from '../../../components/EmptyState'
import Table from '../../../components/Table'
import { formatPrice } from '../../../utils/format'
import { overviewCopy as copy } from '../copy'

/** 只接收已核实的一份报告，加载和失败由所在区块呈现。 */
interface SalesReportProps {
  report: ReportResponse
}

/** 收款和退款共用零起点与同一上限，零日保留原始行。 */
export default function SalesReport({ report }: SalesReportProps) {
  const { days, products } = report
  const peak = Math.max(0, ...days.flatMap(day => [day.paidCents, day.refundCents]))

  /** 无金额时百分比为零，禁止空分母产生无效样式或模拟数据。 */
  function amount(cents: number, refund = false) {
    return <td className="number">
      <span className="trend-bar" data-refund={refund} aria-hidden
        style={{ width: (peak ? 100 * cents / peak : 0) + '%' }} />
      {formatPrice(cents)}
    </td>
  }

  return (
    <div className="queues">
      <section className="surface">
        <header className="toolbar"><div><h2>{copy.trend}</h2><p className="muted">{copy.trendHint}</p></div></header>
        {!peak && <p className="toolbar muted">{copy.noAmounts}</p>}
        <Table label={copy.trend}>
          <thead><tr>
            <th>{copy.day}</th><th className="number">{copy.count}</th>
            <th className="number">{copy.paid}</th><th className="number">{copy.refund}</th>
          </tr></thead>
          <tbody>{days.map(row => <tr key={row.day}>
            <td>{row.day}</td><td className="number">{row.orderCount}</td>
            {amount(row.paidCents)}{amount(row.refundCents, true)}
          </tr>)}</tbody>
        </Table>
      </section>
      <section className="surface">
        <header className="toolbar"><div><h2>{copy.ranking}</h2><p className="muted">{copy.rankHint}</p></div></header>
        {products.length ? <Table label={copy.ranking}>
          <thead><tr>
            <th>{copy.product}</th><th className="number">{copy.sales}</th><th className="number">{copy.subtotal}</th>
          </tr></thead>
          <tbody>{products.map((product, index) => <tr key={product.productId}>
            <td>{index + 1} · {product.title}</td><td className="number">{product.quantity}</td>
            <td className="number">{formatPrice(product.subtotalCents)}</td>
          </tr>)}</tbody>
        </Table> : <EmptyState title={copy.noSales} />}
      </section>
    </div>
  )
}
