/** 从商品逐级核对规格和批次。入库与召回分别交给本场景的独立表单。 */
import { useState } from 'react'
import type { AdminProductResponse, AdminSku, RecallResponse, StockBatch } from '@liteshop/shared-types'
import { usePermission } from '../../../features/session/access'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import EmptyState from '../../../components/EmptyState'
import Notice from '../../../components/Notice'
import Table from '../../../components/Table'
import { common } from '../../../i18n/common'
import { departmentName } from '../../../i18n/status'
import { formatPrice } from '../../../utils/format'
import { productCopy as copy } from '../copy'
import { lotStatus, stockTotals } from '../inventory'
import ProductFacts from './ProductFacts'
import RecallDialog from './RecallDialog'
import ReceiveDialog from './ReceiveDialog'

/** 读取接口没有后台单品详情，直接使用同一筛选页已返回的完整商品快照。 */
interface InventoryDialogProps {
  product: AdminProductResponse
  syncing: boolean
  onRefresh: () => void
  onRecalled: (value: RecallResponse) => void
  onClose: () => void
}

/** 可售数量以接口为准，实物与锁定数量取该规格所有批次合计。 */
export default function InventoryDialog(props: InventoryDialogProps) {
  const { product, syncing, onRefresh, onRecalled, onClose } = props
  const canManage = usePermission('INVENTORY')
  const [receiving, setReceiving] = useState<AdminSku>()
  const [recalling, setRecalling] = useState<{ batch: StockBatch, label: string }>()
  const [received, setReceived] = useState(false)

  /** 成功后刷新当前筛选页，退回规格位置。 */
  function finishReceipt() {
    setReceiving(undefined)
    setReceived(true)
    onRefresh()
  }

  return (
    <Dialog title={copy.inventory} wide onClose={onClose}>
      <div className="spread">
        <div>
          <strong>{product.title}</strong>
          <p className="muted">{departmentName[product.department]} · {product.subtitle}</p>
        </div>
        <Button onClick={onRefresh} busy={syncing}>{common.refresh}</Button>
      </div>
      <details className="product-info">
        <summary>{copy.detail}</summary>
        <ProductFacts product={product} />
      </details>
      <p className="hint">{copy.stockHint}</p>
      {received && <Notice tone="success">{copy.received}</Notice>}
      {product.skus.map(sku => {
        const total = stockTotals(sku)
        return (
          <section className="section stack" key={sku.id}>
            <div className="spread">
              <div>
                <div className="row">
                  <h3>{sku.label} · {formatPrice(sku.priceCents)}</h3>
                  {total.available <= (sku.lowStockThreshold ?? 5) && <span className="badge" data-tone="risk">{copy.low}</span>}
                </div>
                <div className="row numeric small">
                  <strong className="accent">{copy.available} {total.available}</strong>
                  <span>{copy.physical} {total.physical}</span>
                  <span>{copy.weight} {sku.weightGrams || common.noValue}</span>
                  <span>{copy.threshold} {sku.lowStockThreshold ?? 5}</span>
                  <span>{copy.locked} {total.locked}</span>
                </div>
              </div>
              <p className="muted select-all">{copy.skuId} {sku.id}</p>
              {canManage && !product.archived && <Button disabled={syncing} onClick={() => {
                setReceived(false)
                setReceiving(sku)
              }}>{copy.add}</Button>}
            </div>
            {sku.batches.length ? (
              <Table actionColumn={canManage} label={sku.label + ' · ' + copy.lots}>
                <thead><tr>
                  <th>{copy.lot}</th><th>{copy.expiry}</th>
                  <th className="number">{copy.physical}</th><th className="number">{copy.locked}</th>
                  <th>{copy.status}</th>{canManage && <th className="number">{common.action}</th>}
                </tr></thead>
                <tbody>{sku.batches.map(batch => {
                  const status = lotStatus(batch)
                  return (
                    <tr key={batch.id}>
                      <td>{batch.lotNo}</td><td>{batch.expiresOn}</td>
                      <td className="number">{batch.physical}</td><td className="number">{batch.locked}</td>
                      <td><span className="badge" data-tone={status === 'availableLot' ? undefined : 'risk'}>
                        {copy[status]}
                      </span></td>
                      {canManage && <td className="number">
                        {!batch.recalled && <Button disabled={syncing} variant="outline-danger"
                          onClick={() => setRecalling({ batch, label: sku.label })}>{copy.recall}</Button>}
                      </td>}
                    </tr>
                  )
                })}</tbody>
              </Table>
            ) : <EmptyState title={copy.emptyLots} />}
          </section>
        )
      })}
      {receiving && <ReceiveDialog title={product.title} sku={receiving}
        onClose={() => setReceiving(undefined)} onSaved={finishReceipt} />}
      {recalling && <RecallDialog title={product.title + ' · ' + recalling.label}
        batch={recalling.batch} onClose={() => setRecalling(undefined)}
        onSaved={result => {
          setRecalling(undefined)
          onRecalled(result)
          onRefresh()
        }} />}
    </Dialog>
  )
}
