/** 资金日账与利润按不同日期口径读取。弹窗单独维护筛选，关闭时释放原单和成本快照。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import type { CostUpdate, ProfitLine } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import LoadBoundary from '../../../components/LoadBoundary'
import Pagination from '../../../components/Pagination'
import Table from '../../../components/Table'
import WriteDialog from '../../../features/operations/WriteDialog'
import usePagination from '../../../hooks/usePagination'
import { common } from '../../../i18n/common'
import { profitService } from '../../../services/profits'
import { businessDate } from '../../../utils/businessTime'
import { fieldValue } from '../../../utils/form'
import { formatPrice, formatTime } from '../../../utils/format'
import { costChange, profitCopy as copy } from '../profit'

// 明细与整店汇总共用字段顺序，避免把买家运费错当实际物流支出。
const amounts = ['paidCents', 'refundedCents', 'freightCents', 'shippingCents', 'costCents', 'profitCents'] as const

/** 未核定的成本不能当作零，也不从列表页反推利润。 */
function showAmount(value: number | null) {
  return value === null ? copy.pending : formatPrice(value)
}

/** 初始收款日沿用开窗时的对账日期。 */
interface ProfitDialogProps {
  day: string
  onClose: () => void
}

/** 保存指定行时使用打开表单的版本，成功后重读当前筛选对应的所有汇总。 */
export default function ProfitDialog({ day, onClose }: ProfitDialogProps) {
  const paging = usePagination()
  const [filters, setFilters] = useState<{ day: string; orderId?: string; productId?: string }>({ day })
  const [line, setLine] = useState<ProfitLine>()
  const [saved, setSaved] = useState(false)
  const [filled, setFilled] = useState(false)
  const params = { ...filters, page: paging.page, size: paging.size }
  const query = useQuery({ queryKey: ['profit', params], queryFn: () => profitService.report(params) })
  return <Dialog title={copy.open} wide onClose={onClose}>
    <form className="row" autoComplete="off" onSubmit={event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      paging.setPage(1)
      setSaved(false)
      const next = { day: fieldValue(form, 'day'), orderId: fieldValue(form, 'orderId') || undefined,
        productId: fieldValue(form, 'productId') || undefined }
      if (paging.page === 1 && next.day === filters.day && next.orderId === filters.orderId
        && next.productId === filters.productId) void query.refetch()
      else setFilters(next)
    }}>
      <label className="field">{copy.day}<input name="day" type="date" required max={businessDate()} defaultValue={day} /></label>
      <label className="field">{copy.order}<input name="orderId" maxLength={64} /></label>
      <label className="field">{copy.product}<input name="productId" maxLength={64} /></label>
      <Button type="submit" disabled={query.isFetching}><Search aria-hidden />{copy.query}</Button>
    </form>
    {saved && <p role="status">{copy.saved}</p>}
    <LoadBoundary query={query}>{data => <>
      <p className="muted">{copy.hint}</p>
      <dl className="form-grid">
        {amounts.map(key => <div key={key}><dt>{copy[key]}</dt><dd className="numeric">{showAmount(data[key])}</dd></div>)}
        <div><dt>{copy.missing}</dt><dd>{data.pending}</dd></div>
      </dl>
      {!data.list.length ? <p>{data.total ? common.overflow : copy.empty}</p> : <Table label={copy.open} actionColumn>
        <thead><tr><th>{copy.order}</th><th>{copy.productLine}</th><th>{copy.remaining}</th>
          {amounts.map(key => <th key={key}>{copy[key]}</th>)}<th>{common.action}</th>
        </tr></thead>
        <tbody>{data.list.map(item => <tr key={item.orderId + '-' + item.skuId}>
          <td>{item.orderNo}<p>{formatTime(item.paidAt)}</p><p className="select-all">{item.orderId}</p></td>
          <td>{item.title} · {item.skuLabel}<p className="select-all">{item.productId}</p></td>
          <td>{item.quantity} / {item.returned}</td>
          {amounts.map(key => <td className="number" key={key}>{showAmount(item[key])}</td>)}
          <td><Button disabled={query.isFetching} onClick={() => {
            setLine(item)
            setSaved(false)
            setFilled(false)
          }}>{copy.update}</Button></td>
        </tr>)}</tbody>
      </Table>}
      <Pagination paging={paging} total={data.total} />
    </>}</LoadBoundary>
    {line && <WriteDialog title={copy.update} onClose={() => setLine(undefined)} disabled={!filled}
      read={form => costChange(line, form)} perform={(body: CostUpdate, id) => profitService.save(line.orderId, body, id)}
      onSuccess={() => { setLine(undefined); setSaved(true); void query.refetch() }}>
      <strong>{line.orderNo} · {line.title} · {line.skuLabel}</strong>
      <p>{copy.unchanged}</p>
      <div className="stack" onChange={event => {
        const inputs = event.currentTarget.querySelectorAll('input')
        setFilled(Array.from(inputs).some(item => !!item.value))
      }}>
        <label className="field">{copy.unit}<input type="number" name="unitCents" min={0} max={2147483647} /></label>
        <label className="field">{copy.shipping}<input type="number" name="shippingCents" min={0} max={2147483647} /></label>
      </div>
      <label className="field">{copy.reason}<input required name="reason" maxLength={200} /></label>
    </WriteDialog>}
  </Dialog>
}
