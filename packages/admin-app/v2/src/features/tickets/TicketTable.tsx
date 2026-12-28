/** 工作台和服务列表共用工单入口，顾客正文与门店答复只在主动打开详情后展示。 */
import type { TicketResponse } from '@liteshop/shared-types'
import Button from '../../components/Button'
import Table from '../../components/Table'
import { common } from '../../i18n/common'
import { kindName, ticketName } from '../../i18n/status'
import { formatTime } from '../../utils/format'
import { ticketCopy as copy } from './copy'

/** compact 用于待处理队列，缩略显示引用，详情接受完整工单与订单标识。 */
interface TicketTableProps {
  tickets: TicketResponse[]
  onOpen: (ticket: TicketResponse) => void
  compact?: boolean
}

/** 不使用工单状态代替原订单资金状态。 */
export default function TicketTable({ tickets, onOpen, compact }: TicketTableProps) {
  return (
    <Table actionColumn label={copy.list}>
      <thead><tr>
        <th>{copy.number}</th><th>{copy.type}</th>
        {!compact && <><th>{copy.status}</th><th>{copy.order}</th></>}
        <th className="number">{common.action}</th>
      </tr></thead>
      <tbody>{tickets.map(ticket => (
        <tr key={ticket.id}>
          <td>
            <strong>{compact ? ticket.id.slice(-10) : ticket.id}</strong>
            <p className="muted">{formatTime(ticket.createdAt)}</p>
          </td>
          <td>{ticket.returnQuantity ? copy.partial : kindName[ticket.kind]}</td>
          {!compact && <>
            <td><span className="badge" data-tone={ticket.status === 'OPEN' ? undefined : 'quiet'}>
              {ticketName[ticket.status]}
            </span></td>
            <td>{ticket.orderId}</td>
          </>}
          <td className="number"><Button variant="text" onClick={() => onOpen(ticket)}>{copy.open}</Button></td>
        </tr>
      ))}</tbody>
    </Table>
  )
}
