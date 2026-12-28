/** 经营资料在批次查询和受限商品发布前采用同一快照，缺失的关键字段保留空值提示。 */
import type { AdminProductResponse } from '@liteshop/shared-types'
import { common } from '../../../i18n/common'
import { departmentName } from '../../../i18n/status'
import { productCopy as copy } from '../copy'
import { uploadedKey } from '../artwork'
import ArtworkPreview from './ArtworkPreview'

/** 只展示从本店商品列表取得的文案及素材键，不加载运营文本提供的外部地址。 */
interface ProductFactsProps {
  product: AdminProductResponse
}

/** 商品正文按纯文本显示；只对药品显示批准信息和说明书。 */
export default function ProductFacts({ product }: ProductFactsProps) {
  return (
    <dl className="facts">
      <dt>{copy.department}</dt><dd>{departmentName[product.department]}</dd>
      <dt>{copy.subtitle}</dt><dd>{product.subtitle || common.noValue}</dd>
      <dt>{copy.description}</dt><dd className="preserve">{product.description || common.noValue}</dd>
      <dt>{copy.maker}</dt><dd>{product.manufacturer || common.noValue}</dd>
      {product.department === 'OTC' && <>
        <dt>{copy.approval}</dt><dd>{product.approvalNo || common.noValue}</dd>
        <dt>{copy.instruction}</dt><dd className="preserve">{product.instructions || common.noValue}</dd>
      </>}
      <dt>{copy.warning}</dt><dd className="preserve">{product.warning || common.noValue}</dd>
      <dt>{copy.artwork}</dt><dd>{product.imageKey}
        {uploadedKey(product.imageKey) && <ArtworkPreview imageKey={product.imageKey} imageData={product.imageData} />}
      </dd>
      <dt>{copy.maximum}</dt><dd>{product.maxPerOrder}</dd>
      <dt>{copy.policy}</dt><dd className="preserve">{product.returnPolicy || common.noValue}</dd>
    </dl>
  )
}
