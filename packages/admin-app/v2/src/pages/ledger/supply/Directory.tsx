/** 门店供应商和备货仓档案。与采购共用版本快照，不在浏览器缓存联系方式。 */
import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import type { Supplier, SupplyResponse, SupplyUpdate, Warehouse } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import WriteDialog from '../../../features/operations/WriteDialog'
import { supplyService } from '../../../services/supply'
import { fieldValue } from '../../../utils/form'
import { supplyCopy as copy } from './copy'

/** 当前标签决定可提交的字段，主仓不能在此编辑。 */
interface DirectoryProps {
  data: SupplyResponse
  kind: SupplyUpdate['kind']
  refresh: () => void
}

/** 编辑时原编号和修订号都来自打开表单时的记录，避免重读后的版本被旧输入覆盖。 */
export default function Directory({ data, kind, refresh }: DirectoryProps) {
  const [editing, setEditing] = useState<Warehouse | Supplier | 'new'>()
  const vendor = kind === 'SUPPLIER'
  const rows = vendor ? data.suppliers : data.warehouses
  const row = editing === 'new' ? undefined : editing
  const details = vendor && row ? data.suppliers.find(item => item.id === row.id) : undefined
  const title = vendor ? copy.addSupplier : copy.addWarehouse
  return <>
    <div className="row"><Button onClick={() => setEditing('new')}><Plus aria-hidden />{title}</Button></div>
    {rows.map(item => <div key={item.id} className="spread">
      <span>{item.name} · {item.active ? copy.enabled : copy.inactive}</span>
      {item.id !== 'MAIN' && <Button onClick={() => setEditing(item)}><Pencil aria-hidden />{copy.edit}</Button>}
    </div>)}
    {editing && <WriteDialog title={row ? copy.edit : title} perform={supplyService.save}
      onClose={() => setEditing(undefined)} onSuccess={() => { setEditing(undefined); refresh() }}
      read={form => ({
        kind, name: fieldValue(form, 'name'),
        ...(row ? { id: row.id, revision: row.revision, active: form.has('active') } : {}),
        ...(vendor ? {
          contact: fieldValue(form, 'contact'), phone: fieldValue(form, 'phone'),
          address: fieldValue(form, 'address'), note: fieldValue(form, 'note'),
        } : {}),
      })}>
      <label className="field">{copy.name}<input required name="name" maxLength={80} defaultValue={row?.name} /></label>
      {vendor && (['contact', 'phone', 'address', 'note'] as const).map(key => <label className="field" key={key}>
        {copy[key]}<input name={key} defaultValue={details?.[key]} maxLength={{ contact: 40, phone: 32, address: 200, note: 200 }[key]} />
      </label>)}
      {row && <label className="row"><input type="checkbox" name="active" defaultChecked={row.active} />{copy.enabled}</label>}
    </WriteDialog>}
  </>
}
