/** 库存流水按原单和规格核查，不将内部引用写入页面链接或永久缓存。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import LoadBoundary from '../../components/LoadBoundary'
import PageHeader from '../../components/PageHeader'
import Pagination from '../../components/Pagination'
import Table from '../../components/Table'
import OrderDialog from '../../features/orders/OrderDialog'
import { usePermission } from '../../features/session/access'
import usePagination from '../../hooks/usePagination'
import { common } from '../../i18n/common'
import { productService } from '../../services/products'
import { formatTime } from '../../utils/format'
import { fieldValue } from '../../utils/form'
import { copy, movement } from './copy'
import SupplyDialog from './supply'
import { supplyCopy } from './supply/copy'
import { Warehouse } from 'lucide-react'

/** 数量增加时保留加号，明确零变化与负数量。 */
function signed(value: number) {
  return value > 0 ? '+' + value : String(value)
}

/** 表单条件仅在显式查询后生效，订单详情按独立权限打开。 */
export default function LedgerPage() {
  const paging = usePagination()
  const [filters, setFilters] = useState<{ skuId?: string, orderId?: string }>({})
  const [order, setOrder] = useState('')
  const canView = usePermission('ORDERS')
  const [supply, setSupply] = useState(false)
  const params = { ...filters, page: paging.page, size: paging.size }
  const query = useQuery({ queryKey: ['ledger', params], queryFn: () => productService.ledger(params) })

  return (
    <>
      <PageHeader title={common.routes.ledger} description={copy.intro}
        refreshing={query.isFetching} onRefresh={() => void query.refetch()} />
      <section className="surface">
        <form className="toolbar" autoComplete="off" onSubmit={event => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          setFilters({ skuId: fieldValue(form, 'skuId') || undefined, orderId: fieldValue(form, 'orderId') || undefined })
          paging.setPage(1)
        }} onReset={() => { setFilters({}); paging.setPage(1) }}>
          <div className="row">
            <label className="field">{copy.sku}<input name="skuId" maxLength={64} /></label>
            <label className="field">{copy.order}<input name="orderId" maxLength={64} /></label>
          </div>
          <div className="actions">
            <Button onClick={() => setSupply(true)}><Warehouse aria-hidden />{supplyCopy.open}</Button>
            <Button type="reset">{common.reset}</Button>
            <Button type="submit" variant="primary">{copy.search}</Button>
          </div>
        </form>
        <LoadBoundary query={query}>{data => <>
          {data.list.length ? <Table label={common.routes.ledger}>
            <thead><tr>
              <th>{common.time}</th><th>{copy.lot}</th><th>{copy.type}</th><th>{copy.quantity}</th>
              <th>{copy.physical}</th><th>{copy.locked}</th><th>{copy.order}</th><th>{common.requestId}</th>
            </tr></thead>
            <tbody>{data.list.map(item => <tr key={item.id}>
              <td>{formatTime(item.createdAt)}</td>
              <td>{item.title} · {item.skuLabel}<p className="muted select-all">{item.skuId}</p><strong>{item.lotNo}</strong></td>
              <td>{movement[item.kind]}</td><td className="number">{item.quantity}</td>
              <td className="number">{signed(item.physicalDelta)} / {item.physical}</td>
              <td className="number">{signed(item.lockedDelta)} / {item.locked}</td>
              <td>{item.orderId && canView
                ? <Button variant="text" onClick={() => setOrder(item.orderId)}>{item.orderId}</Button>
                : item.orderId || common.noValue}</td>
              <td className="select-all">{item.requestId}</td>
            </tr>)}</tbody>
          </Table> : <EmptyState title={data.total ? common.overflow : copy.empty} />}
          <Pagination paging={paging} total={data.total} />
        </>}</LoadBoundary>
      </section>
      {order && canView && <OrderDialog orderId={order} onClose={() => setOrder('')} />}
      {supply && <SupplyDialog onClose={() => setSupply(false)} />}
    </>
  )
}
