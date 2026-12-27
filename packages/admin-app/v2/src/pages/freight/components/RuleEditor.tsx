/** 分区规则编辑器。受限地区、已占地区明确禁选，保留当前规则已选项以便修正。 */
import type { FreightRule } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import { copy } from '../copy'
import { regions, remote } from '../rules'
import type { RuleRow } from '../rules'

/** 所有值受父级草稿控制，以行键独立更新。 */
interface RuleEditorProps {
  row: RuleRow
  occupied: Set<string>
  onChange: (rule: FreightRule) => void
  onRemove: () => void
}

/** 禁运规则不保存隐含费率。改计费单位时仍需重新确认整套规则。 */
export default function RuleEditor({ row, occupied, onChange, onRemove }: RuleEditorProps) {
  const { rule, base } = row
  const weight = rule.mode === 'WEIGHT'

  /** 允许数字输入短暂为空，校验失败前不把空值悄悄转成零。 */
  function amount(field: 'firstCents' | 'stepCents' | 'firstUnits' | 'stepUnits', label: string, fee = false) {
    return <label className="field">{label}
      <input type="number" required min={fee ? 0 : 1} max={fee ? 10000000 : 1000000}
        value={Number.isNaN(rule[field]) ? '' : rule[field]}
        onChange={event => onChange({ ...rule, [field]: event.target.valueAsNumber })} />
    </label>
  }

  return (
    <div className="section stack">
      <div className="spread">
        <strong>{base ? copy.base : copy.coverage}</strong>
        <label className="row">{copy.mode}
          <select value={rule.mode} onChange={event => {
            const mode = event.target.value as FreightRule['mode']
            const blocked = { firstCents: 0, stepCents: 0, firstUnits: 1, stepUnits: 1 }
            onChange({ ...rule, mode, ...(mode === 'BLOCK' ? blocked : {}) })
          }}>
            {Object.entries(copy.types).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {!base && <Button variant="outline-danger" onClick={onRemove}>{copy.remove}</Button>}
      </div>
      {!base && <div className="regions">
        {regions.map(region => {
          const checked = rule.regions.includes(region)
          const denied = rule.department === 'OTC' && remote.includes(region) && rule.mode !== 'BLOCK'
          return <label key={region} className="check-line">
            <input type="checkbox" checked={checked} disabled={!checked && (occupied.has(region) || denied)}
              onChange={() => onChange({ ...rule, regions: checked
                ? rule.regions.filter(value => value !== region) : [...rule.regions, region] })} />
            {region}
          </label>
        })}
      </div>}
      {rule.mode !== 'BLOCK' && <div className="form-grid">
        {amount('firstUnits', weight ? copy.firstWeight : copy.firstCount)}
        {amount('firstCents', copy.firstPrice, true)}
        {amount('stepUnits', weight ? copy.stepWeight : copy.stepCount)}
        {amount('stepCents', copy.stepPrice, true)}
      </div>}
    </div>
  )
}
