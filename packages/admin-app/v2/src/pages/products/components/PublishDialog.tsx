/** 第二位发布人员复核下架商品的原资料与规格，避免列表一键误上架受限品。 */
import type { AdminProductResponse } from '@liteshop/shared-types'
import Dialog from '../../../components/Dialog'
import FormActions from '../../../components/FormActions'
import Table from '../../../components/Table'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { common } from '../../../i18n/common'
import { productService } from '../../../services/products'
import { formatPrice } from '../../../utils/format'
import { productCopy as copy } from '../copy'
import ProductFacts from './ProductFacts'

/** 只允许有发布权限且非最后编辑人的账号从本行进入。 */
interface PublishDialogProps {
  product: AdminProductResponse
  onClose: () => void
  onPublished: (product: AdminProductResponse) => void
}

/** 保留确认时商品修订号，后端再次核对是否可以发布。 */
export default function PublishDialog({ product, onClose, onPublished }: PublishDialogProps) {
  const save = useDebounceAction({ perform: productService.publish, onSuccess: onPublished })
  return (
    <Dialog title={copy.reviewPublish} wide locked={save.pending} onClose={onClose}>
      <strong>{product.title}</strong>
      <ProductFacts product={product} />
      <Table label={copy.spec}>
        <thead><tr><th>{copy.spec}</th><th>{copy.unitPrice}</th><th>{copy.weight}</th><th>{copy.available}</th></tr></thead>
        <tbody>{product.skus.map(sku => <tr key={sku.id}>
          <td>{sku.label}</td><td>{formatPrice(sku.priceCents)}</td>
          <td>{sku.weightGrams || common.noValue}</td><td>{sku.availableStock}</td>
        </tr>)}</tbody>
      </Table>
      <form className="stack" onSubmit={event => {
        event.preventDefault()
        if (product.requiresOtherReviewer || product.archived || product.published) return
        save.run({ productId: product.id, body: { revision: product.revision, published: true } })
      }}>
        <label className="check-line"><input type="checkbox" required disabled={save.pending} />{copy.verified}</label>
        <FormActions label={copy.confirmPublish} action={save} />
      </form>
    </Dialog>
  )
}
