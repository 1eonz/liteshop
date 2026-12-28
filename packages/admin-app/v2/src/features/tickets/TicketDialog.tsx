/** 服务工作区与待办共用原单核验。只呈现关联商品和资金状态，无履约资料入口。 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { TicketResponse } from '@liteshop/shared-types'
import Button from '../../components/Button'
import Dialog from '../../components/Dialog'
import LoadBoundary from '../../components/LoadBoundary'
import Notice from '../../components/Notice'
import { useSession } from '../session/state'
import { common } from '../../i18n/common'
import { kindName, orderName, paymentName, ticketName } from '../../i18n/status'
import { orderService } from '../../services/orders'
import { formatPrice } from '../../utils/format'
import { orderCopy } from '../orders/copy'
import { scopedOrder } from '../orders/shipping'
import Receipt from '../returns/Receipt'
import { returnCopy } from '../returns/copy'
import ReplyForm from './ReplyForm'
import { ticketCopy as copy } from './copy'

/** 只依赖工单引用与原单引用，状态和正文取原单接口的最新版本。 */
interface TicketDialogProps {
  ticket: Pick<TicketResponse, 'id' | 'orderId'>
  onClose: () => void
}

/** 写入后即使工单移出当前筛选，也保留详情，供运营核对是否仍在退款中。 */
export default function TicketDialog({ ticket, onClose }: TicketDialogProps) {
  const client = useQueryClient()
  const [locked, setLocked] = useState(false)
  const [saved, setSaved] = useState(false)
  const [failure, setFailure] = useState<Error>()
  const query = useQuery({
    queryKey: ['ticket-order', ticket.orderId],
    // 服务处理无需缓存收件地址，避免同一订单的履约权限影响工单页面。
    queryFn: () => orderService.get(ticket.orderId).then(value => scopedOrder(ticket.orderId, value)),
  })

  /** 成功和网络失败都要查原单。读回前禁止在旧表单上重复提交。 */
  function recheck(error?: Error) {
    setFailure(error)
    setSaved(!error)
    refresh()
  }

  /** 查询可能确认未决退款。先读回原单，再刷新业务队列，防止仍显示查询前的状态。 */
  function refresh() {
    const owner = useSession.getState().operator
    void query.refetch().then(() => {
      // 切店后即便等待的原单此时才返回，也不能再触发另一家店的请求。
      if (useSession.getState().operator !== owner) return
      for (const group of ['summary', 'tickets', 'orders', 'report', 'ledger', 'funds', 'products']) {
        void client.invalidateQueries({ queryKey: [group] })
      }
    })
  }

  return (
    <Dialog title={copy.title} onClose={onClose} locked={locked}>
      {saved && <Notice tone="success">{copy.success}</Notice>}
      {failure && <Notice error={failure}>{copy.uncertain}</Notice>}
      <LoadBoundary query={query}>{order => {
        const latest = order.tickets.find(item => item.id === ticket.id && item.orderId === order.id)
        const line = order.groups.flatMap(group => group.items).find(item => item.skuId === latest?.skuId)
        if (!latest) return <Notice tone="risk">{copy.unknown}</Notice>

        return (
          <>
            <div className="spread">
              <strong>{latest.returnQuantity ? copy.partial : kindName[latest.kind]}</strong>
              <span className="badge">{ticketName[latest.status]}</span>
            </div>
            <dl className="facts">
              <dt>{copy.number}</dt><dd>{latest.id}</dd>
              <dt>{copy.original}</dt><dd>{order.orderNo}</dd>
              <dt>{copy.related}</dt><dd>{line ? line.title + ' · ' + line.skuLabel : common.noValue}</dd>
              <dt>{orderCopy.state}</dt><dd>{orderName[order.status]}</dd>
              <dt>{orderCopy.payment}</dt><dd><strong>{paymentName[order.paymentStatus]}</strong></dd>
              <dt>{copy.all}</dt><dd className="number">{formatPrice(order.totalCents)}</dd>
              {order.refundedCents !== undefined && <>
                <dt>{orderCopy.refunded}</dt><dd className="number">{formatPrice(order.refundedCents)}</dd>
              </>}
              {latest.kind === 'REFUND' && latest.refundCents !== undefined && <>
                <dt>{copy.amount}</dt><dd className="number">{formatPrice(latest.refundCents)}</dd>
              </>}
              {order.holdReason && <><dt>{orderCopy.hold}</dt><dd>{order.holdReason}</dd></>}
              <dt>{copy.description}</dt><dd className="preserve">{latest.description}</dd>
              {latest.reply && <><dt>{copy.reply}</dt><dd className="preserve">{latest.reply}</dd></>}
            </dl>
            {!!latest.returnQuantity && <strong>{returnCopy.requested(latest.returnQuantity)}</strong>}
            {latest.returnRequested && (latest.inspection
              ? <Receipt receipt={latest.inspection} />
              : latest.status === 'OPEN' && <Notice>{returnCopy.pending}</Notice>)}
            <ReplyForm ticket={latest} order={order} syncing={query.isFetching} onLock={setLocked}
              onRecheck={recheck} />
          </>
        )
      }}</LoadBoundary>
      <div className="actions">
        <Button disabled={locked || query.isFetching} busy={query.isFetching}
          onClick={refresh}>{copy.reviewOrder}</Button>
      </div>
    </Dialog>
  )
}
