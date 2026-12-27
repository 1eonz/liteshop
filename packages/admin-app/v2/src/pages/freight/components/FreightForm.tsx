/** 同一店铺全部规则作为一个版本提交，页面不保存半套配置。 */
import { useState } from 'react'
import type { Department, FreightResponse } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import FormActions from '../../../components/FormActions'
import Notice from '../../../components/Notice'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { departmentName } from '../../../i18n/status'
import { freightService } from '../../../services/freight'
import { copy } from '../copy'
import { regions, ruleRow, validRules } from '../rules'
import RuleEditor from './RuleEditor'

/** 初始快照在版本变更时由上层整体替换。 */
interface FreightFormProps {
  data: FreightResponse
  onSaved: (data: FreightResponse) => void
  onEdit: () => void
}

/** 规则更新时必须重新确认旧报价失效，点击放弃则恢复完整快照。 */
export default function FreightForm({ data, onSaved, onEdit }: FreightFormProps) {
  const [rows, setRows] = useState(() => data.rules.map(rule => ruleRow(rule)))
  const [confirmed, setConfirmed] = useState(false)
  const save = useDebounceAction({ perform: freightService.save, onSuccess: onSaved })
  const valid = validRules(rows)
  const changed = JSON.stringify(rows.map(row => row.rule)) !== JSON.stringify(data.rules)

  /** 每次修改只更新受影响行，保存时仍提交所有规则。 */
  function change(next: typeof rows) {
    setRows(next)
    setConfirmed(false)
    onEdit()
  }

  return (
    <form className="stack" onSubmit={event => {
      event.preventDefault()
      if (valid && confirmed && changed) save.run({ revision: data.revision, rules: rows.map(row => row.rule) })
    }}>
      <fieldset className="stack" disabled={save.pending}>
        <p className="hint">{copy.latest} {data.revision} · {copy.hint}</p>
        {(Object.keys(departmentName) as Department[]).map(department => {
          const section = rows.filter(row => row.rule.department === department)
          const occupied = new Set(section.flatMap(row => row.rule.regions))
          const base = section.find(row => row.base)
          return <section key={department} className="surface padded stack">
            <div className="spread">
              <h2>{departmentName[department]}</h2>
              {base && <Button disabled={occupied.size >= regions.length} onClick={() => {
                change([...rows, ruleRow({ ...base.rule, regions: [] }, false)])
              }}>{copy.add}</Button>}
            </div>
            {section.map(row => <RuleEditor row={row} key={row.key} occupied={occupied}
              onChange={rule => change(rows.map(item => item.key === row.key ? { ...row, rule } : item))}
              onRemove={() => change(rows.filter(item => item.key !== row.key))} />)}
          </section>
        })}
        {!valid && <Notice tone="risk">{copy.invalid}</Notice>}
        <label className="check-line"><input type="checkbox" required checked={confirmed} disabled={!changed}
          onChange={event => setConfirmed(event.target.checked)} />{copy.confirm}</label>
        <div className="spread">
          <Button disabled={!changed} onClick={() => change(data.rules.map(rule => ruleRow(rule)))}>{copy.discard}</Button>
          <FormActions label={copy.save} action={save} blocked={!valid || !confirmed || !changed} />
        </div>
      </fieldset>
    </form>
  )
}
