/** 采购只按原单操作。管理岗可建单、取消及退回，仓配仅按批次实收。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import type { PurchaseResponse, PurchaseUpdate, Supplier } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import Pagination from '../../../components/Pagination'
import LoadBoundary from '../../../components/LoadBoundary'
import Table from '../../../components/Table'
import WriteDialog from '../../../features/operations/WriteDialog'
import usePagination from '../../../hooks/usePagination'
import { common } from '../../../i18n/common'
import { supplyService } from '../../../services/supply'
import { formatPrice, formatTime } from '../../../utils/format'
import { fieldValue } from '../../../utils/form'
import { supplyCopy as copy } from './copy'
import { purchaseAction } from './model'
import ProductPicker from './ProductPicker'

/** 选规格后进入采购单。联系人等档案详情始终不进入请求。 */
interface PurchasesProps {
  suppliers: Supplier[]
  manager: boolean
  refresh: () => void
  onBatch: (id: string, title: string) => void
}

/** 只在库存工作区打开采购标签时读取本店采购单。 */
export default function Purchases({ suppliers, manager, refresh, onBatch }: PurchasesProps) {
  const paging = usePagination()
  const [selecting, setSelecting] = useState(false)
  const [sku, setSku] = useState<{ id: string; title: string }>()
  const [edit, setEdit] = useState<{ order: PurchaseResponse; action: PurchaseUpdate['action'] }>()
  const active = suppliers.filter(item => item.active)
  const query = useQuery({
    queryKey: ['purchases', paging.page, paging.size],
    queryFn: () => supplyService.list(paging.page, paging.size),
  })

  /** 收退后刷新真实数量，不能依据提交值提前推算入库结果。 */
  function done() {
    if (sku) paging.setPage(1)
    setSku(undefined)
    setEdit(undefined)
    refresh()
  }

  return <>
    {manager && <div className="row">
      <Button disabled={!active.length} onClick={() => setSelecting(true)}><Plus aria-hidden />{copy.create}</Button>
      {!active.length && <span>{copy.needSupplier}</span>}
    </div>}
    <LoadBoundary query={query}>{data => <>
      {!data.list.length ? <p>{copy.empty}</p> : <Table label={copy.purchases} actionColumn>
        <thead><tr>
          <th>{copy.product}</th>{manager && <th>{copy.suppliers} · {copy.amount}</th>}
          <th>{copy.quantity} / {copy.returned}</th><th>{copy.lot}</th><th>{common.action}</th>
        </tr></thead>
        <tbody>{data.list.map(order => <tr key={order.id}>
          <td>{order.title} · {order.skuLabel}<p>{formatTime(order.createdAt)}</p><p>{order.id}</p></td>
          {manager && <td>{order.supplierName} · {formatPrice(order.unitCents)}</td>}
          <td>{order.quantity} / {order.returned}<p>{copy.status[order.status]}</p></td>
          <td>{order.lotNo || common.noValue}<p>{order.expiresOn}</p></td>
          <td><div className="row">
            {order.status === 'PENDING' && <>
              <Button onClick={() => setEdit({ order, action: 'RECEIVE' })}>{copy.actions.RECEIVE}</Button>
              {manager && <Button onClick={() => setEdit({ order, action: 'CANCEL' })}>{copy.actions.CANCEL}</Button>}
            </>}
            {manager && order.status === 'RECEIVED' && <Button
              onClick={() => setEdit({ order, action: 'RETURN' })}>{copy.actions.RETURN}</Button>}
            {order.batchId && <Button onClick={() => onBatch(order.batchId,
              [order.title, order.skuLabel, order.lotNo].join(' · '))}>{copy.batch}</Button>}
          </div></td>
        </tr>)}</tbody>
      </Table>}
      <Pagination paging={paging} total={data.total} />
    </>}</LoadBoundary>
    {manager && selecting && <Dialog title={copy.selectSku} onClose={() => setSelecting(false)}>
      <ProductPicker onChoose={(id, title) => { setSelecting(false); setSku({ id, title }) }} />
    </Dialog>}
    {manager && sku && <WriteDialog title={copy.create} perform={supplyService.create}
      onSuccess={done} onClose={() => setSku(undefined)} read={form => ({
        skuId: sku.id, supplierId: fieldValue(form, 'supplierId'),
        quantity: Number(form.get('quantity')), unitCents: Number(form.get('unitCents')),
      })}>
      <strong>{sku.title}</strong>
      <label className="field">{copy.suppliers}<select name="supplierId" required>
        {active.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label>
      <label className="field">{copy.quantity}<input type="number" name="quantity" min={1} max={1000000} required /></label>
      <label className="field">{copy.price}<input type="number" name="unitCents" min={1} max={2147483647} required /></label>
      <p className="muted">{copy.amountLimit}</p>
    </WriteDialog>}
    {edit && (manager || edit.action === 'RECEIVE') && <WriteDialog title={copy.actions[edit.action]}
      perform={(body: PurchaseUpdate, id) => supplyService.update(edit.order.id, body, id)}
      read={form => purchaseAction(edit.order, edit.action, form)} onSuccess={done} onClose={() => setEdit(undefined)}>
      <strong>{edit.order.title} · {edit.order.skuLabel} × {edit.order.quantity}</strong>
      <p>{edit.order.id}</p>
      {edit.action === 'RECEIVE' ? <>
        <label className="field">{copy.lot}<input name="lotNo" required maxLength={48} /></label>
        <label className="field">{copy.expiry}<input name="expiresOn" type="date" required /></label>
      </> : <>
        {edit.action === 'RETURN' && <label className="field">{copy.returnedQuantity}
          <input type="number" name="quantity" min={1} max={edit.order.quantity - edit.order.returned} required />
        </label>}
        <label className="field">{copy.reason}<input required name="reason" maxLength={200} /></label>
      </>}
    </WriteDialog>}
  </>
}
