/** 凭证只展示下单与支付时保留的商品、批准资料和实际出库批号。 */
import type { VoucherResponse } from '@liteshop/shared-types'
import { common } from '../../i18n/common'
import { formatPrice, formatTime } from '../../utils/format'
import { orderCopy } from '../orders/copy'
import { careCopy as copy } from './copy'

/** 缺少原单凭证时不从现有商品目录推导或补造。 */
interface VoucherProps {
  voucher: VoucherResponse | null
}

/** 交易总额取原始分值，按行标注成交单价与数量，不以商品行计算实收。 */
export default function Voucher({ voucher }: VoucherProps) {
  if (!voucher) return <p className="muted">{copy.unavailable}</p>
  return (
    <details className="care-voucher">
      <summary>
        {copy.voucher} · {voucher.orderNo} · {voucher.shopName}
      </summary>
      <p className="hint">{copy.voucherHint}</p>
      <dl className="facts">
        <dt>{copy.paidAt}</dt>
        <dd>{formatTime(voucher.paidAt)}</dd>
        <dt>{copy.received}</dt>
        <dd className="number">{formatPrice(voucher.paidCents)}</dd>
        <dt>{orderCopy.refunded}</dt>
        <dd className="number">{formatPrice(voucher.refundedCents)}</dd>
      </dl>
      {voucher.lines.map((line, index) => (
        <section key={index} className="section stack">
          <div className="spread">
            <strong>
              {line.title} · {line.label}
            </strong>
            <span>
              {formatPrice(line.unitCents)}
              {orderCopy.each(line.quantity)}
            </span>
          </div>
          <dl className="facts">
            <dt>{copy.lots}</dt>
            <dd>{line.lots.join('、') || common.noValue}</dd>
            <dt>{copy.manufacturer}</dt>
            <dd>{line.manufacturer || common.noValue}</dd>
            <dt>{copy.approval}</dt>
            <dd>{line.approvalNo || common.noValue}</dd>
          </dl>
        </section>
      ))}
    </details>
  )
}
