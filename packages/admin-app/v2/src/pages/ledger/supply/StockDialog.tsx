/** 按批次查看各仓余额和经办记录，提交实盘或调拨前固定原仓快照。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { StockMoveCreate, Warehouse, WarehouseBalance } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import Pagination from '../../../components/Pagination'
import LoadBoundary from '../../../components/LoadBoundary'
import Table from '../../../components/Table'
import WriteDialog from '../../../features/operations/WriteDialog'
import usePagination from '../../../hooks/usePagination'
import { common } from '../../../i18n/common'
import { supplyService } from '../../../services/supply'
import { formatTime } from '../../../utils/format'
import { supplyCopy as copy } from './copy'
import { moveAction } from './model'

/** 采购单或已有商品批次均可打开，仓库按本次档案列表解析。 */
interface StockDialogProps {
  batchId: string
  title: string
  warehouses: Warehouse[]
  refresh: () => void
  onClose: () => void
}

/** 仅用当前批次返回的实物和锁定数求出调拨上限，效期和召回由服务端再次校验。 */
export default function StockDialog({ batchId, title, warehouses, refresh, onClose }: StockDialogProps) {
  const paging = usePagination()
  const [edit, setEdit] = useState<{ source: WarehouseBalance; action: StockMoveCreate['action'] }>()
  const [amount, setAmount] = useState('')
  const transfer = edit?.action === 'TRANSFER'
  const active = warehouses.filter(item => item.active)
  const query = useQuery({
    queryKey: ['stockMoves', batchId, paging.page, paging.size],
    queryFn: () => supplyService.balances(batchId, paging.page, paging.size),
  })
  /** 停用仓仍能追溯。档案异常时保留原始编号以便核实。 */
  function name(id: string) {
    return warehouses.find(row => row.id === id)?.name ?? id
  }
  return <Dialog title={copy.batches} onClose={onClose} wide>
    <div className="spread"><strong>{title}</strong>
      <Button disabled={query.isFetching} onClick={() => void query.refetch()}>{common.refresh}</Button>
    </div>
    <p className="muted">{copy.shelf}</p>
    <LoadBoundary query={query}>{data => <>
      <Table label={copy.balances} actionColumn>
        <thead><tr><th>{copy.warehouses}</th><th>{copy.summary}</th><th>{common.action}</th></tr></thead>
        <tbody>{data.balances.map(source => <tr key={source.warehouseId}>
          <td>{name(source.warehouseId)}</td><td>{source.physical} / {source.locked}</td>
          <td>{active.some(item => item.id === source.warehouseId) && <div className="row">
            {(['COUNT', 'TRANSFER'] as const).map(action => <Button key={action}
              disabled={query.isFetching || (action === 'TRANSFER' && (active.length < 2 || source.physical <= source.locked))}
              onClick={() => { setAmount(''); setEdit({ source, action }) }}>{copy.actions[action]}</Button>)}
          </div>}</td>
        </tr>)}</tbody>
      </Table>
      <h3>{copy.moves}</h3>
      {!!data.list.length && <Table label={copy.moves}>
        <thead><tr><th>{common.time}</th><th>{common.action}</th><th>{copy.changes}</th><th>{copy.reason}</th><th>{copy.operator}</th></tr></thead>
        <tbody>{data.list.map(row => <tr key={row.id}>
          <td>{formatTime(row.createdAt)}</td>
          <td>{copy.actions[row.action]} · {name(row.warehouseId)}{row.targetId && ' → ' + name(row.targetId)}</td>
          <td>{row.before} → {row.after}</td><td>{row.reason}</td><td>{row.actorId}</td>
        </tr>)}</tbody>
      </Table>}
      <Pagination paging={paging} total={data.total} />
    </>}</LoadBoundary>
    {edit && <WriteDialog title={copy.actions[edit.action]} perform={supplyService.move}
      onClose={() => setEdit(undefined)} onSuccess={() => { setEdit(undefined); paging.setPage(1); refresh() }}
      read={form => moveAction(batchId, edit.source, edit.action, form)}>
      <strong>{title} · {name(edit.source.warehouseId)}</strong>
      <p>{copy.summary} · {edit.source.physical} / {edit.source.locked}</p>
      {transfer && <label className="field">{copy.target}<select name="targetId" required>
        {active.filter(row => row.id !== edit.source.warehouseId).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label>}
      <label className="field">{transfer ? copy.transfer : copy.count}
        <input name="quantity" required type="number" value={amount} onChange={event => setAmount(event.target.value)}
          min={transfer ? 1 : edit.source.locked} max={transfer ? edit.source.physical - edit.source.locked : 1000000} />
      </label>
      {!transfer && amount && <p role="status">{copy.difference} · {Number(amount) - edit.source.physical}</p>}
      <label className="field">{copy.reason}<input name="reason" required maxLength={200} /></label>
    </WriteDialog>}
  </Dialog>
}
