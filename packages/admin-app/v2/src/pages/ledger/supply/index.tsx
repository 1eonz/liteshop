/** 库存流水的采购与分仓入口。仅主动打开时读取当前店铺的档案和业务记录。 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import LoadBoundary from '../../../components/LoadBoundary'
import { usePermission } from '../../../features/session/access'
import { supplyService } from '../../../services/supply'
import Directory from './Directory'
import ProductPicker from './ProductPicker'
import Purchases from './Purchases'
import StockDialog from './StockDialog'
import { supplyCopy as copy } from './copy'

/** 管理岗比仓配多档案维护和采购金额。 */
interface SupplyDialogProps {
  onClose: () => void
}

/** 变更后同时更新批次、库存工作区和工作台，防止已入库仍显示旧数量。 */
export default function SupplyDialog({ onClose }: SupplyDialogProps) {
  const [tab, setTab] = useState<'purchases' | 'suppliers' | 'warehouses' | 'batches'>('purchases')
  const [batch, setBatch] = useState<{ id: string; title: string }>()
  const manager = usePermission('SETTINGS')
  const client = useQueryClient()
  const data = useQuery({ queryKey: ['supply'], queryFn: supplyService.read })
  const [saved, setSaved] = useState(false)
  /** 复用服务端快照重新读取，避免根据前端结果推算批次和成本。 */
  function refresh() {
    setSaved(true)
    for (const key of ['supply', 'purchases', 'stockMoves', 'products', 'ledger', 'summary', 'profit']) {
      void client.invalidateQueries({ queryKey: [key] })
    }
  }
  /** 从已有采购单或商品批次定位分仓。 */
  function openBatch(id: string, title: string) {
    setBatch({ id, title })
  }
  return <Dialog title={copy.open} wide onClose={onClose}>
    <div className="row">
      {(['purchases', 'batches', 'suppliers', 'warehouses'] as const).map(key =>
        (manager || key === 'purchases' || key === 'batches') && <Button key={key} aria-pressed={tab === key}
          variant={tab === key ? 'primary' : 'quiet'} onClick={() => { setSaved(false); setTab(key) }}>{copy[key]}</Button>)}
    </div>
    {saved && <p role="status" className="accent">{copy.saved}</p>}
    <LoadBoundary query={data}>{result => <>
      {manager && (tab === 'suppliers' || tab === 'warehouses') && <Directory key={tab} data={result}
        kind={tab === 'suppliers' ? 'SUPPLIER' : 'WAREHOUSE'} refresh={refresh} />}
      {tab === 'purchases' && <Purchases suppliers={result.suppliers} manager={manager} refresh={refresh} onBatch={openBatch} />}
      {tab === 'batches' && <ProductPicker batch onChoose={openBatch} />}
      {batch && <StockDialog batchId={batch.id} title={batch.title} warehouses={result.warehouses}
        refresh={refresh} onClose={() => setBatch(undefined)} />}
    </>}</LoadBoundary>
  </Dialog>
}
