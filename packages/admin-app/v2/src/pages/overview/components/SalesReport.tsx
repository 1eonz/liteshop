/** 使用后端七日趋势和原单排行。条形长度只用于比较，同一行保留精确金额与件数。 */
import type { ReportResponse } from '@liteshop/shared-types'
import EmptyState from '../../../components/EmptyState'
import Table from '../../../components/Table'
import { formatPrice } from '../../../utils/format'
import { overviewCopy as copy } from '../copy'
import { summarizeReport } from '../report'

/** 只接收已核实的一份报告，加载和失败由所在区块呈现。 */
interface SalesReportProps {
  report: ReportResponse
}

/** 收款和退款共用零起点与同一上限，零日保留原始行。 */
export default function SalesReport({ report }: SalesReportProps) {
  const { days, products } = report
  const { paid, refunded, orders, peak } = summarizeReport(days)

  return (
    <div className="queues">
      <section className="surface">
        <header className="toolbar"><div><h2>{copy.trend}</h2><p className="muted">{copy.trendHint}</p></div></header>
        <dl className="report-summary" aria-label={copy.totals}>
          <div><dt>{copy.count}</dt><dd>{orders}</dd></div>
          <div><dt>{copy.paid}</dt><dd>{formatPrice(paid)}</dd></div>
          <div><dt>{copy.refund}</dt><dd>{formatPrice(refunded)}</dd></div>
        </dl>
        {/* 成对柱保留零基线，日期与具体数值在同区表格完整提供，读屏只需读一次。 */}
        {peak > 0 ? <div className="report-trend" aria-hidden>
          {days.map(day => <div className="report-day" key={day.day}>
            <div>
              <span style={{ height: 100 * day.paidCents / peak + '%' }} />
              <span style={{ height: 100 * day.refundCents / peak + '%' }} />
            </div>
            <span>{day.day.slice(5)}</span>
          </div>)}
        </div> : <p className="toolbar muted">{copy.noAmounts}</p>}
        <Table label={copy.trend}>
          <thead><tr>
            <th>{copy.day}</th><th className="number">{copy.count}</th>
            <th className="number">{copy.paid}</th><th className="number">{copy.refund}</th>
          </tr></thead>
          <tbody>{days.map(row => <tr key={row.day}>
            <td>{row.day}</td><td className="number">{row.orderCount}</td>
            <td className="number">{formatPrice(row.paidCents)}</td>
            <td className="number">{formatPrice(row.refundCents)}</td>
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
