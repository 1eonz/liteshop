/** 单批验收行。允许同批按状态和处置拆分，明细不足或超出显示未完成。 */
import Button from '../../components/Button'
import { blankCount, canRestock } from './inspection'
import type { CountRow, LotCount } from './inspection'
import { returnCopy as copy } from './copy'

/** 原单行和批号不可修改，只将新一组清点行交回父表单。 */
interface LotEditorProps {
  value: LotCount
  requested: number
  onChange: (rows: CountRow[]) => void
}

/** 切换实物状态必须重新勾选复入，避免开封行沿用上一行的可售判断。 */
export default function LotEditor({ value, requested, onChange }: LotEditorProps) {
  const { lot, line, rows } = value
  const limit = lot.returnableQuantity ?? lot.quantity
  const maximum = requested ? Math.min(limit, requested) : limit
  const counted = rows.reduce((sum, row) => sum + (row.quantity || 0), 0)
  const valid = requested ? counted <= maximum : counted === limit

  /** 拆出一件时保留原行状态和行键，数量变化后原行复入需再次确认。 */
  function split() {
    const source = rows.find(row => row.quantity > 1)
    const next = rows.map(row => row === source ? { ...row, quantity: row.quantity - 1, restock: false } : row)
    onChange([...next, blankCount(1)])
  }

  /** 保持同一批次其他已核实条目不变。 */
  function patch(row: CountRow, changes: Partial<CountRow>) {
    onChange(rows.map(entry => row.key === entry.key ? { ...entry, ...changes } : entry))
  }

  return (
    <section className="section stack">
      <div className="spread">
        <div>
          <h3>{line.title} · {line.skuLabel}</h3>
          <p className="muted">{copy.lot} {lot.lotNo} · {copy.original} {lot.quantity}</p>
        </div>
        <strong className={valid ? 'accent' : 'risk'}>{copy.received} {counted} / {limit}</strong>
      </div>
      {requested > 0 && <div className="row">
        <span>{copy.available} {limit}</span>
        {limit > 0 && <Button onClick={() => onChange(rows.length ? [] : [blankCount(1)])}>
          {rows.length ? copy.deselect : copy.select}
        </Button>}
      </div>}
      {line.returnPolicy && <p className="hint">{line.returnPolicy}</p>}
      {rows.map(row => <div key={row.key} className="form-grid">
        <label className="field">{copy.count}
          <input type="number" min={1} max={maximum} required value={Number.isNaN(row.quantity) ? '' : row.quantity}
            onChange={event => patch(row, { quantity: event.target.valueAsNumber, restock: false })} />
        </label>
        <label className="field">{copy.condition}
          <select required value={row.condition} onChange={event => patch(row, {
            condition: event.target.value as CountRow['condition'], restock: false,
          })}>
            <option value="">{copy.choose}</option>
            {Object.entries(copy.conditions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {canRestock(line, row.condition)
          ? <label className="check-line"><input type="checkbox" checked={row.restock}
              onChange={event => patch(row, { restock: event.target.checked })} />{copy.restock}</label>
          : <span className="muted">{copy.isolated}</span>}
        {rows.length > 1 && <Button variant="text" onClick={() => onChange(rows.filter(item => item.key !== row.key))}>
          {copy.remove}
        </Button>}
      </div>)}
      {rows.length > 0 && rows.length < maximum && <Button onClick={split}>{copy.split}</Button>}
    </section>
  )
}
