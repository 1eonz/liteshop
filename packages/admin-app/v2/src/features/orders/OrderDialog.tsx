/** 工作台、列表和召回结果都通过此入口按订单引用取回本店最新详情。 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { AdminOrderResponse } from '@liteshop/shared-types'
import Button from '../../components/Button'
import Dialog from '../../components/Dialog'
import LoadBoundary from '../../components/LoadBoundary'
import Notice from '../../components/Notice'
import useDebounceAction from '../../hooks/useDebounceAction'
import { orderService } from '../../services/orders'
import OrderDetails from './OrderDetails'
import ShipForm from './ShipForm'
import { mayShip, needsShippingCheck } from './shipping'
import { orderCopy as copy } from './copy'
import './orders.css'

/** 上层只传订单引用，避免把列表快照当成实时发货授权。 */
interface OrderDialogProps {
  orderId: string
  onClose: () => void
}

/** 出库、平台核对不共用按钮。每次写入后立即复查原单及当前可见列表。 */
export default function OrderDialog({ orderId, onClose }: OrderDialogProps) {
  const client = useQueryClient()
  const key = ['order-detail', orderId]
  const order = useQuery({ queryKey: key, queryFn: () => orderService.get(orderId) })
  const [message, setMessage] = useState<'shipped' | 'checked'>()
  const [failure, setFailure] = useState<Error>()
  const sync = useDebounceAction({
    perform: orderService.check, cooldownMs: 500,
    onSuccess: value => reflect(value, 'checked'), onError: review,
  })

  /** 重新核实列表和概览，详情须单独查单以免依赖写请求的缓存结果。 */
  function refresh() {
    void order.refetch()
    for (const group of ['orders', 'summary', 'products']) {
      void client.invalidateQueries({ queryKey: [group] })
    }
  }

  /** 优先撤下旧地址和出库按钮，再核对最新业务状态。 */
  function reflect(value: AdminOrderResponse, kind: 'shipped' | 'checked') {
    client.setQueryData(key, value)
    setFailure(undefined)
    setMessage(kind)
    refresh()
  }

  /** 超时可能已出库，先查原单，不能直接重复扣减。 */
  function review(error: Error) {
    setFailure(error)
    setMessage(undefined)
    refresh()
  }

  return (
    <Dialog title={copy.title} wide onClose={onClose} locked={sync.pending}>
      {message && <Notice tone="success">{copy[message]}</Notice>}
      {failure && <Notice error={failure}>{copy.uncertain}</Notice>}
      <LoadBoundary query={order}>{data => (
        <>
          <OrderDetails order={data} hideAddress={order.isFetching} />
          {mayShip(data) && (
            <ShipForm order={data} syncing={order.isFetching}
              onSaved={value => reflect(value, 'shipped')} onReview={review} />
          )}
          <div className="actions">
            <Button disabled={order.isFetching || sync.pending} busy={order.isFetching}
              onClick={() => void order.refetch()}>{copy.lookUp}</Button>
            {needsShippingCheck(data) && (
              <Button variant="primary" disabled={sync.disabled || order.isFetching}
                busy={sync.pending} onClick={() => sync.run(orderId)}>{copy.check}</Button>
            )}
          </div>
        </>
      )}</LoadBoundary>
    </Dialog>
  )
}
