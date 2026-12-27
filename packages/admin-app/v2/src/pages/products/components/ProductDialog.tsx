/** 从空白或下架快照编辑完整商品，库存和发布动作独立。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AdminProductResponse, CategoryResponse, Department } from '@liteshop/shared-types'
import Dialog from '../../../components/Dialog'
import FormActions from '../../../components/FormActions'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { departmentName } from '../../../i18n/status'
import { productService } from '../../../services/products'
import { productCopy as copy } from '../copy'
import { productDraft, skuDrafts, validSkus } from '../draft'
import type { SkuRow } from '../draft'
import SkuEditor from './SkuEditor'

/** 本机演示店可以选已核准的示例，独立开店和正式构建只接受本店素材键。 */
const examples = __LOCAL__ ? {
  DAILY: ['towel', 'bottle', 'mask', 'pouch'], PRIVATE: ['massage', 'ring'], OTC: ['vitamin', 'ointment', 'lozenge'],
} : null

/** 当前门店、可选展示分类和原草稿由本页提供。 */
interface ProductDialogProps {
  shop: string
  categories: CategoryResponse[]
  product?: AdminProductResponse
  onClose: () => void
  onSaved: (product: AdminProductResponse) => void
}

/** 同一草稿保持规格绑定，切换监管类目时重建分类与素材选择。 */
export default function ProductDialog(props: ProductDialogProps) {
  const { shop, product, categories, onClose, onSaved } = props
  const [department, setDepartment] = useState<Department>(product?.department ?? 'DAILY')
  const [rows, setRows] = useState<SkuRow[]>(() =>
    product ? product.skus.map(source => ({ key: source.id, source })) : [{ key: crypto.randomUUID() }])
  const [warning, setWarning] = useState('')
  const save = useDebounceAction({ perform: productService.saveDraft, onSuccess: onSaved })
  const otc = department === 'OTC'
  const groups = categories.filter(item => item.department === department && item.active)
  const artwork = __LOCAL__ && (shop === 'qihe' || shop === 'songyu') ? examples?.[department] : undefined

  /** 只在已完整填写规格时发起写入，同意图重试保持字段顺序不变。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const skus = skuDrafts(form, rows)
    if (!validSkus(skus)) return setWarning(copy.invalidSku)
    setWarning('')
    const body = productDraft(form, department, skus)
    if (!product) return save.run({ body })
    save.run({ productId: product.id, body: { ...body, revision: product.revision } })
  }

  return (
    <Dialog title={product ? copy.edit : copy.create} locked={save.pending} onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        <fieldset disabled={save.pending} className="stack">
          <div className="form-grid">
            <label className="field">{copy.department}
              <select disabled={!!product} value={department} onChange={event => setDepartment(event.target.value as Department)}>
                {Object.entries(departmentName).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="field">{copy.category}
              <select key={department} name="categoryId" defaultValue={product?.categoryId ?? ''}>
                <option value="">{copy.uncategorized}</option>
                {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
              </select>
            </label>
          </div>
          <label className="field">{copy.name}<input name="title" maxLength={80} defaultValue={product?.title} required /></label>
          <label className="field">{copy.subtitle}<input name="subtitle" maxLength={120} defaultValue={product?.subtitle} required /></label>
          <div className="form-grid">
            <label className="field">{copy.artwork}
              <input key={department} name="imageKey" list="artwork" pattern="[a-z][a-z0-9\-]{0,63}" maxLength={64}
                defaultValue={product?.imageKey} required />
              {artwork && <datalist id="artwork">{artwork.map(key => <option key={key} value={key} />)}</datalist>}
              <span className="hint">{copy.artworkHint} {artwork?.join(' / ')}</span>
            </label>
            <label className="field">{copy.maximum}
              <input type="number" name="maxPerOrder" min={1} max={99} defaultValue={product?.maxPerOrder} required />
            </label>
          </div>
          <label className="field">{copy.description}
            <textarea name="description" maxLength={2000} defaultValue={product?.description} required />
          </label>
          <label className="field">{copy.maker}
            <input name="manufacturer" maxLength={160} required={otc} defaultValue={product?.manufacturer} />
          </label>
          {otc && <>
            <label className="field">{copy.approval}
              <input name="approvalNo" maxLength={100} defaultValue={product?.approvalNo} required />
            </label>
            <label className="field">{copy.instruction}
              <textarea name="instructions" maxLength={6000} defaultValue={product?.instructions} required />
            </label>
          </>}
          <label className="field">{copy.warning}
            <textarea name="warning" maxLength={1000} required={department !== 'DAILY'} defaultValue={product?.warning} />
          </label>
          <label className="field">{copy.policy}
            <textarea name="returnPolicy" maxLength={500} defaultValue={product?.returnPolicy} required />
          </label>
          <SkuEditor rows={rows} onChange={setRows} />
        </fieldset>
        <p className="hint">{copy.draftHint}</p>
        <FormActions label={copy.saveDraft} action={save} warning={warning} />
      </form>
    </Dialog>
  )
}
