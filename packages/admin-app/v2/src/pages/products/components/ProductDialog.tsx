/** 从空白或下架快照编辑完整商品，库存和发布动作独立。 */
import { lazy, Suspense, useState } from 'react'
import type { FormEvent } from 'react'
import type { AdminProductResponse, ArtworkResponse, CategoryResponse, Department } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import FormActions from '../../../components/FormActions'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { departmentName } from '../../../i18n/status'
import { productService } from '../../../services/products'
import { productCopy as copy } from '../copy'
import { acceptedArtwork, artworkChoices, currentArtwork, uploadedKey } from '../artwork'
import ArtworkGallery from './ArtworkGallery'
import ArtworkPreview from './ArtworkPreview'
import { productDraft, skuDrafts, validSkus } from '../draft'
import type { SkuRow } from '../draft'
import SkuEditor from './SkuEditor'

/** 分块暂时不可用时保留已填写的商品资料，仍可选择本店图库或手动输入图片编号。 */
function ArtworkUnavailable() {
  return <p role="status" className="hint">{copy.previewError}</p>
}

// 选图分块仅在本机编辑演示商品时挂载，正式构建不带演示缩略图。
const ArtworkChoices = __LOCAL__
  ? lazy(() => import('./ArtworkChoices').catch(() => ({ default: ArtworkUnavailable })))
  : null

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
  const [imageKey, setImageKey] = useState(product?.imageKey ?? '')
  const [gallery, setGallery] = useState(false)
  const [selection, setSelection] = useState<{ shop: string, item: ArtworkResponse }>()
  const uploaded = currentArtwork(shop, department, selection)
  const knownKey = uploaded?.imageKey ?? product?.imageKey
  const [rows, setRows] = useState<SkuRow[]>(() =>
    product ? product.skus.map(source => ({ key: source.id, source })) : [{ key: crypto.randomUUID() }])
  const [warning, setWarning] = useState('')
  const save = useDebounceAction({ perform: productService.saveDraft, onSuccess: onSaved })
  const otc = department === 'OTC'
  const groups = categories.filter(item => item.department === department && item.active)
  const artwork = artworkChoices(__LOCAL__, shop, department)
  const invalidArtwork = Boolean(imageKey) && !acceptedArtwork(imageKey, artwork, knownKey)

  /** 只在已完整填写规格时发起写入，同意图重试保持字段顺序不变。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (!acceptedArtwork(imageKey, artwork, knownKey)) {
      event.currentTarget.querySelector<HTMLInputElement>('input[name="imageKey"]')?.focus()
      return
    }
    const skus = skuDrafts(form, rows)
    if (!validSkus(skus)) return setWarning(copy.invalidSku)
    setWarning('')
    const body = productDraft(form, department, skus)
    if (!product) return save.run({ body })
    save.run({ productId: product.id, body: { ...body, revision: product.revision } })
  }

  return (
    <Dialog title={product ? copy.edit : copy.create} locked={save.pending} onClose={onClose} wide>
      <form className="stack product-draft" onSubmit={submit}>
        <fieldset disabled={save.pending} className="stack">
          <h3>{copy.detail}</h3>
          <div className="form-grid product-basics">
            <label className="field">{copy.department}
              <select disabled={!!product} value={department} onChange={event => {
                setDepartment(event.target.value as Department)
                setImageKey('')
                setSelection(undefined)
              }}>
                {Object.entries(departmentName).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="field">{copy.category}
              <select key={department} name="categoryId" defaultValue={product?.categoryId ?? ''}>
                <option value="">{copy.uncategorized}</option>
                {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
              </select>
            </label>
            <label className="field">{copy.maximum}
              <input type="number" name="maxPerOrder" min={1} max={99} defaultValue={product?.maxPerOrder} required />
            </label>
          </div>
          <div className="form-grid">
            <label className="field">{copy.name}<input name="title" maxLength={80} defaultValue={product?.title} required /></label>
            <label className="field">{copy.subtitle}<input name="subtitle" maxLength={120} defaultValue={product?.subtitle} required /></label>
          </div>
          <div className="spread product-gallery-heading">
            <h3>{copy.preview}</h3>
            <Button onClick={() => setGallery(true)}>{copy.gallery}</Button>
          </div>
          {/* 先选图再核对编号，选取和手输都更新同一字段。上传图仅显示本店本分类已确认的内容。 */}
          {artwork && ArtworkChoices && <Suspense fallback={<p role="status" className="hint">{copy.loadingArt}</p>}>
            <ArtworkChoices choices={artwork} selected={imageKey} onChange={setImageKey} />
          </Suspense>}
          {uploadedKey(imageKey) && !invalidArtwork &&
            <ArtworkPreview imageKey={imageKey} imageData={uploaded?.imageData ?? product?.imageData} />}
          <div className="field product-image-code">
            <label htmlFor="product-artwork-key">{copy.artwork}</label>
            <input id="product-artwork-key" name="imageKey" maxLength={64} required autoComplete="off"
              placeholder={copy.artworkPlaceholder} aria-describedby="product-artwork-help" aria-invalid={invalidArtwork}
              value={imageKey} onChange={event => setImageKey(event.target.value)} />
            <span id="product-artwork-help" className={invalidArtwork ? 'risk small' : 'hint'} aria-live="polite">
              {invalidArtwork ? copy.invalidArtwork : copy.artworkHint}
            </span>
          </div>
          <h3 className="product-description-heading">{copy.instructions}</h3>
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
          <div className="form-grid">
            <label className="field">{copy.warning}
              <textarea name="warning" maxLength={1000} required={department !== 'DAILY'} defaultValue={product?.warning} />
            </label>
            <label className="field">{copy.policy}
              <textarea name="returnPolicy" maxLength={500} defaultValue={product?.returnPolicy} required />
            </label>
          </div>
          <SkuEditor rows={rows} onChange={setRows} />
        </fieldset>
        <p className="hint">{copy.draftHint}</p>
        <FormActions label={copy.saveDraft} action={save} warning={warning} />
      </form>
      {gallery && <ArtworkGallery key={shop + department} shop={shop} department={department}
        selected={imageKey} referenced={product?.imageKey} onClose={() => setGallery(false)}
        onChoose={item => {
          setSelection({ shop, item })
          setImageKey(item.imageKey)
          setGallery(false)
        }}
        onArchive={key => {
          if (key === imageKey) setImageKey('')
          if (key === uploaded?.imageKey) setSelection(undefined)
        }} />}
    </Dialog>
  )
}
