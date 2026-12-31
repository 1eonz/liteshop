/** 完整规格组编辑，新增行与既有行均以稳定标识绑定表单，移除时保持其他规格的输入不变。 */
import Button from '../../../components/Button'
import type { SkuRow } from '../draft'
import { productCopy as copy } from '../copy'

/** 已有批次不能通过移除或重命名改变商品身份。 */
interface SkuEditorProps {
  rows: SkuRow[]
  onChange: (rows: SkuRow[]) => void
}

/** 单品至少一个规格，最多五十个；缺失重量不设默认值，必须由运营核实。 */
export default function SkuEditor({ rows, onChange }: SkuEditorProps) {
  return (
    <section className="stack sku-editor">
      <h3>{copy.spec}</h3><p className="hint">{copy.skuHint}</p>
      {rows.map(({ key, source }, index) => (
        <div key={key} className="stack section">
          <div className="spread">
            <strong>{copy.spec} {index + 1}</strong>
            <Button variant="text" disabled={rows.length < 2 || !!source?.batches.length}
              onClick={() => onChange(rows.filter(row => row.key !== key))}>{copy.removeSku}</Button>
          </div>
          <div className="form-grid sku-fields">
            <label className="field">{copy.skuLabel}
              <input name={key + '-label'} maxLength={80} required defaultValue={source?.label}
                readOnly={!!source?.batches.length} />
            </label>
            <label className="field">{copy.price}
              <input name={key + '-price'} type="number" required min={1} max={2147483647} defaultValue={source?.priceCents} />
            </label>
            <label className="field">{copy.weight}
              <input name={key + '-grams'} type="number" required min={1} max={1000000} defaultValue={source?.weightGrams || ''} />
            </label>
            <label className="field">{copy.threshold}
              <input name={key + '-threshold'} type="number" required min={0} max={1000000} defaultValue={source?.lowStockThreshold ?? 5} />
            </label>
          </div>
        </div>
      ))}
      <Button disabled={rows.length >= 50} onClick={() => onChange([...rows, { key: crypto.randomUUID() }])}>
        {copy.newSku}
      </Button>
    </section>
  )
}
