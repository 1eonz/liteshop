/** 召回结果独立于商品列表生命周期，列表刷新失败也能核对已返回的订单。 */
import { useState } from 'react'
import type { RecallResponse } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import EmptyState from '../../../components/EmptyState'
import Notice from '../../../components/Notice'
import { usePermission } from '../../../features/session/access'
import OrderDialog from '../../../features/orders/OrderDialog'
import { productCopy as copy } from '../copy'

/** 只能从当次召回响应取得影响单，关闭后不持久化关联数据。 */
interface AffectedDialogProps {
  result: RecallResponse
  onClose: () => void
}

/** 直接向已鉴权的本店订单入口传递引用，不将其拼进页面路由。 */
export default function AffectedDialog({ result, onClose }: AffectedDialogProps) {
  const canOrder = usePermission('ORDERS')
  const [orderId, setOrderId] = useState<string>()
  return (
    <Dialog title={copy.affected} onClose={onClose}>
      <Notice tone="success">{copy.done}</Notice>
      {result.affectedOrders.length ? (
        <>
          {canOrder && <p className="muted">{copy.orderHint}</p>}
          <ul>{result.affectedOrders.map(id => (
            <li key={id}><Button className="order-reference" disabled={!canOrder} variant="text" onClick={() => setOrderId(id)}>{id}</Button></li>
          ))}</ul>
        </>
      ) : <EmptyState title={copy.noAffected} />}
      <div className="actions"><Button onClick={onClose}>{copy.end}</Button></div>
      {canOrder && orderId && <OrderDialog orderId={orderId} onClose={() => setOrderId(undefined)} />}
    </Dialog>
  )
}
