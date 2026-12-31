/** 订单工作区负责状态筛选和分页，详情留在当前页面，关闭后返回原列表。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import LoadBoundary from '../../components/LoadBoundary'
import PageHeader from '../../components/PageHeader'
import Pagination from '../../components/Pagination'
import OrderDialog from '../../features/orders/OrderDialog'
import OrderTable from '../../features/orders/OrderTable'
import { orderCopy as copy } from '../../features/orders/copy'
import usePagination, { useFilter } from '../../hooks/usePagination'
import { common } from '../../i18n/common'
import { orderName } from '../../i18n/status'
import { orderService } from '../../services/orders'
import './orders.css'

/** 仅向服务端发送受支持的订单状态，不把当前页当作全店筛选结果。 */
export default function OrdersPage() {
  const paging = usePagination()
  const { page, size } = paging
  const { selected: status, select } = useFilter('status', orderName)
  const [orderId, setOrderId] = useState<string>()
  const query = useQuery({
    queryKey: ['orders', status, page, size],
    queryFn: () => orderService.list({ status, page, size }),
  })

  /** 切换状态先回首页。桌面单选与手机下拉都使用同一个路由筛选，不保留两份本地值。 */
  function changeStatus(value: string) {
    paging.setPage(1)
    select(value)
  }

  const statuses = Object.entries({ '': common.selectAll, ...orderName })

  return (
    <>
      <PageHeader title={common.routes.orders} description={copy.intro}
        refreshing={query.isFetching} onRefresh={() => void query.refetch({ cancelRefetch: false })} />
      <section className="surface">
        <div className="toolbar order-filter">
          <fieldset>
            <legend className="sr-only">{copy.state}</legend>
            {statuses.map(([key, label]) => (
              <label key={key}>
                <input type="radio" name="status" className="sr-only" value={key}
                  checked={key === (status ?? '')} onChange={() => changeStatus(key)} />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="row">{copy.state}
            <select value={status ?? ''} onChange={event => changeStatus(event.target.value)}>
              {statuses.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>
        <LoadBoundary query={query}>{result => (
          <>
            {result.list.length ? <OrderTable orders={result.list} onOpen={setOrderId} />
              : <EmptyState title={result.total ? common.overflow : copy.empty}>
                {/* 当前状态已无记录时一次恢复全部；越界但仍有记录时沿用分页器保留原状态。 */}
                {!result.total && status && <Button onClick={() => changeStatus('')}>{common.clearFilters}</Button>}
              </EmptyState>}
            <Pagination total={result.total} paging={paging} />
          </>
        )}</LoadBoundary>
      </section>
      {orderId && <OrderDialog orderId={orderId} onClose={() => setOrderId(undefined)} />}
    </>
  )
}
