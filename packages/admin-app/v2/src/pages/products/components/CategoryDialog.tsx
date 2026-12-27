/** 根据当前类别创建展示分类，已存在的分类仅允许修改名称、排序和状态。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { CategoryResponse, Department } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import FormActions from '../../../components/FormActions'
import Notice from '../../../components/Notice'
import Table from '../../../components/Table'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { common } from '../../../i18n/common'
import { departmentName } from '../../../i18n/status'
import { productService } from '../../../services/products'
import { fieldValue } from '../../../utils/form'
import { productCopy as copy } from '../copy'

/** 分类数据与商品筛选共用一个查询。 */
interface CategoryDialogProps {
  items: CategoryResponse[]
  onClose: () => void
  onRefresh: () => void
}

/** 编辑保留点击时快照，防止刷新后将旧草稿写到新版本。 */
export default function CategoryDialog({ items, onClose, onRefresh }: CategoryDialogProps) {
  const [selected, setSelected] = useState<CategoryResponse | 'new'>()
  const [saved, setSaved] = useState(false)
  const current = selected === 'new' ? undefined : selected
  const save = useDebounceAction({ perform: productService.saveCategory, onSuccess: () => {
    setSelected(undefined)
    setSaved(true)
    onRefresh()
  } })

  /** 每次打开独立表单时清除上一次的错误和意图。 */
  function open(value: CategoryResponse | 'new') {
    save.reset()
    setSelected(value)
    setSaved(false)
  }

  /** 编辑时沿用初始分类号，不允许移动监管类目。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = fieldValue(form, 'name')
    const position = Number(form.get('position'))
    if (!current) {
      return save.run({ body: { name, position, department: fieldValue(form, 'department') as Department } })
    }
    save.run({ categoryId: current.id, body: {
      name, position, revision: current.revision, active: form.has('active'),
    } })
  }

  return (
    <Dialog title={copy.manage} wide onClose={onClose}>
      <div className="spread"><p className="hint">{copy.groupHint}</p>
        <Button variant="primary" disabled={items.length >= 100} onClick={() => open('new')}>{copy.createGroup}</Button>
      </div>
      {saved && <Notice tone="success">{copy.groupSaved}</Notice>}
      {items.length ? <Table label={copy.manage} actionColumn>
        <thead><tr><th>{copy.groupName}</th><th>{copy.department}</th><th>{copy.position}</th><th>{common.action}</th></tr></thead>
        <tbody>{items.map(item => <tr key={item.id}>
          <td>{item.name} {!item.active && <span className="badge" data-tone="quiet">{copy.inactive}</span>}</td>
          <td>{departmentName[item.department]}</td><td>{item.position}</td>
          <td><Button variant="text" onClick={() => open(item)}>{copy.editGroup}</Button></td>
        </tr>)}</tbody>
      </Table> : <p className="muted">{copy.noGroups}</p>}
      {selected && <Dialog title={current ? copy.editGroup : copy.createGroup}
        onClose={() => setSelected(undefined)} locked={save.pending}>
        <form className="stack" onSubmit={submit}>
          <fieldset className="stack" disabled={save.pending}>
            <label className="field">{copy.department}
              <select name="department" defaultValue={current?.department} disabled={!!current}>
                {Object.entries(departmentName).map(([code, label]) => <option value={code} key={code}>{label}</option>)}
              </select>
            </label>
            <label className="field">{copy.groupName}<input name="name" required maxLength={32} defaultValue={current?.name} /></label>
            <label className="field">{copy.position}
              <input type="number" name="position" required min={0} max={9999} defaultValue={current?.position ?? 0} />
            </label>
            {current && <label className="check-line">
              <input type="checkbox" name="active" defaultChecked={current.active} />{copy.active}
            </label>}
          </fieldset>
          <FormActions action={save} />
        </form>
      </Dialog>}
    </Dialog>
  )
}
