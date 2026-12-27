/** 低库存从服务端汇总下钻到各规格的实数，详情关闭后释放盘点结果。 */
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Dialog from '../../../components/Dialog'
import EmptyState from '../../../components/EmptyState'
import LoadBoundary from '../../../components/LoadBoundary'
import Table from '../../../components/Table'
import { destinations } from '../../../routes/areas'
import Pagination from '../../../components/Pagination'
import usePagination from '../../../hooks/usePagination'
import { productService } from '../../../services/products'
import { overviewCopy as copy } from '../copy'

/** 关闭后返回概览对应指标。 */
interface LowStockDialogProps {
  onClose: () => void
}

/** 不创建虚拟的库存报表或本地排序。 */
export default function LowStockDialog({ onClose }: LowStockDialogProps) {
  const paging = usePagination()
  // 服务端按预警商品分页，当前页再按规格阈值陈列，分页总数是商品数。
  const params = { page: paging.page, size: paging.size, lowStock: true }
  const query = useQuery({ queryKey: ['products', params], queryFn: () => productService.list(params) })

  return (
    <Dialog title={copy.watch} onClose={onClose} wide>
      <p className="muted">{copy.stockHint}</p>
      <LoadBoundary query={query}>{result => <>
        {result.list.length ? <Table label={copy.watch}>
          <thead><tr><th>{copy.product}</th><th>{copy.sku}</th>
            <th className="number">{copy.quantity}</th><th className="number">{copy.threshold}</th>
          </tr></thead>
          <tbody>{result.list.flatMap(product => product.skus
            .filter(sku => sku.availableStock <= (sku.lowStockThreshold ?? 5))
            .map(sku => <tr key={sku.id}>
              <td>{product.title}</td><td>{sku.label}</td><td className="number risk">{sku.availableStock}</td>
              <td className="number">{sku.lowStockThreshold ?? 5}</td>
            </tr>))}</tbody>
        </Table> : <EmptyState title={copy.stockEmpty} />}
        <Pagination total={result.total} paging={paging} />
      </>}</LoadBoundary>
      <div className="actions"><Link className="text-link" to={destinations.products}>{copy.goStock}</Link></div>
    </Dialog>
  )
}
