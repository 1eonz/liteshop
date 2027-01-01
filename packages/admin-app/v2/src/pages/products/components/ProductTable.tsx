/** 商品主表仅负责陈列全店筛选结果。更新发布按行管理，避免一行失败覆盖其他商品反馈。 */
import type { AdminProductResponse, CategoryResponse } from '@liteshop/shared-types'
import { useState } from 'react'
import { usePermission } from '../../../features/session/access'
import Dialog from '../../../components/Dialog'
import Button from '../../../components/Button'
import Notice from '../../../components/Notice'
import Table from '../../../components/Table'
import { common } from '../../../i18n/common'
import { departmentName } from '../../../i18n/status'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { productService } from '../../../services/products'
import { formatPrice } from '../../../utils/format'
import PublishDialog from './PublishDialog'
import { productCopy as copy } from '../copy'

/** 表格与数据行共用查询状态、查看规格与发布变更事件。 */
interface ProductTableProps {
  products: AdminProductResponse[]
  categories: CategoryResponse[]
  groupsReady: boolean
  syncing: boolean
  onEdit: (product: AdminProductResponse) => void
  onOpen: (id: string) => void
  onRefresh: () => void
  onPublished: (product: AdminProductResponse) => void
}

/** 每行绑定独立的发布意图和修订号。 */
interface ProductRowProps extends Omit<ProductTableProps, 'products'> {
  product: AdminProductResponse
}

/** 上下架按钮仅改变发布状态，可购买标签由接口另行返回。 */
function ProductRow(props: ProductRowProps) {
  const { product, syncing, onOpen, onRefresh, onPublished, onEdit } = props
  const canPublish = usePermission('PUBLISH')
  const canEdit = usePermission('EDIT')
  const [review, setReview] = useState<AdminProductResponse>()
  const [confirm, setConfirm] = useState(false)
  const archive = useDebounceAction({
    perform: productService.archive,
    onSuccess: value => {
      setConfirm(false)
      onPublished(value)
    },
  })
  const publish = useDebounceAction({
    perform: productService.publish, onSuccess: onPublished, onError: onRefresh,
  })
  const group = props.categories.find(category => category.id === product.categoryId)
  const stock = product.skus.reduce((sum, sku) => sum + sku.availableStock, 0)

  /** 发送明确的目标状态。冲突后重新取数，禁止自动反转最新状态。 */
  function changePublication() {
    if (!product.published && product.department !== 'DAILY') {
      setReview(product)
      return
    }
    publish.run({
      productId: product.id, body: { revision: product.revision, published: !product.published },
    })
  }

  const archiveLabel = product.archived ? copy.restore : copy.archive
  const blocked = syncing || publish.pending || archive.pending
  const state = product.published ? copy.shelf : copy.hidden
  const needsReviewer = !product.published && product.requiresOtherReviewer

  return (
    <>
      <tr data-busy={publish.pending}>
        <td className="product-name">
          <strong>{product.title}</strong>
          <p className="muted">{departmentName[product.department]}{group ? ' · ' + group.name : ''}</p>
        </td>
        <td><span className="badge" data-tone={product.published ? undefined : 'quiet'}>
          {product.archived ? copy.archived : state}
        </span></td>
        <td className={product.available ? undefined : 'muted'}>{product.available ? copy.open : copy.blocked}</td>
        <td className="number amount">{formatPrice(product.priceCents)}</td>
        <td className="number">{product.skus.length}</td>
        <td className="number">{stock}</td>
        <td><div className="actions product-actions">
          <Button variant="text" disabled={blocked}
            onClick={() => onOpen(product.id)}>{copy.check}</Button>
          {canEdit && !product.published && <>
            {!product.archived && <Button variant="text" disabled={blocked || !props.groupsReady}
              onClick={() => onEdit(product)}>{copy.edit}</Button>}
            <Button variant="text" disabled={blocked} onClick={() => setConfirm(true)}>{archiveLabel}</Button>
          </>}
          {canPublish && !product.archived && (needsReviewer
            ? <span className="muted">{copy.reviewer}</span>
            : <Button className="product-publication" data-removal={product.published}
                disabled={publish.disabled || blocked} busy={publish.pending}
                onClick={changePublication}>{product.published ? copy.remove : copy.put}</Button>)}
          {review && canPublish && !needsReviewer && <PublishDialog product={review}
            onClose={() => setReview(undefined)} onPublished={value => {
              setReview(undefined)
              onPublished(value)
            }} />}
          {confirm && <Dialog title={archiveLabel} locked={archive.pending} onClose={() => setConfirm(false)}>
            <strong>{product.title}</strong><p>{product.archived ? copy.confirmRestore : copy.confirmArchive}</p>
            <Notice error={archive.error} />
            <Button variant="primary" disabled={archive.disabled} busy={archive.pending} onClick={() => archive.run({
              productId: product.id, body: { revision: product.revision, archived: !product.archived },
            })}>{archiveLabel}</Button>
          </Dialog>}
        </div></td>
      </tr>
      {publish.error && <tr><td colSpan={7} className="product-error"><Notice error={publish.error} /></td></tr>}
    </>
  )
}

/** 一行一个商品，规格差异和库存批号在独立详情中展开。 */
export default function ProductTable({ products, ...actions }: ProductTableProps) {
  return (
    <Table actionColumn label={common.routes.products}>
      <thead><tr>
        <th>{copy.name}</th><th>{copy.published}</th><th>{copy.sale}</th>
        <th className="number">{copy.value}</th><th className="number">{copy.count}</th>
        <th className="number">{copy.stock}</th><th className="number">{common.action}</th>
      </tr></thead>
      <tbody>{products.map(product => <ProductRow key={product.id} product={product} {...actions} />)}</tbody>
    </Table>
  )
}
