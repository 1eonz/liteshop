/** 供工单和订单共同展示实收事实，不通过退款结果反推库存。 */
import type { ReturnReceiptResponse } from '@liteshop/shared-types'
import { formatTime } from '../../utils/format'
import { returnCopy as copy } from './copy'

/** 使用服务端回执原值，数量均为件。 */
interface ReceiptProps {
  receipt: ReturnReceiptResponse
}

/** 证据和内部判断不在摘要中出现。 */
export default function Receipt({ receipt }: ReceiptProps) {
  return <section className="section">
    <h3>{copy.receipt} · {formatTime(receipt.createdAt)}</h3>
    <p className="muted">{receipt.id}</p>
    <div className="row">
      <strong>{copy.received} {receipt.received}</strong>
      <span>{copy.restocked} {receipt.restocked}</span><span>{copy.isolated} {receipt.quarantined}</span>
    </div>
  </section>
}
