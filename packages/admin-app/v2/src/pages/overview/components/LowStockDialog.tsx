/** 低库存从服务端汇总下钻到各规格的实数，详情关闭后释放盘点结果。 */
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Dialog from '../../../components/Dialog'
import EmptyState from '../../../components/EmptyState'
import LoadBoundary from '../../../components/LoadBoundary'
import Table from '../../../components/Table'
import { destinations } from '../../../routes/areas'
import { stockCandidates } from '../queues'
import { overviewCopy as copy } from '../copy'

/** 关闭后返回概览对应指标。 */
interface LowStockDialogProps {
  onClose: () => void
}

/** 不创建虚拟的库存报表或本地排序。 */
export default function LowStockDialog({ onClose }: LowStockDialogProps) {
  const query = useQuery({
    queryKey: ['products', 'watch'],
    queryFn: ({ signal }) => stockCandidates(signal),
  })

  return (
    <Dialog title={copy.watch} onClose={onClose} wide>
      <p className="muted">{copy.stockHint}</p>
      <LoadBoundary query={query}>{rows => rows.length ? (
        <Table label={copy.watch}>
          <thead><tr><th>{copy.product}</th><th>{copy.sku}</th><th className="number">{copy.quantity}</th></tr></thead>
          <tbody>{rows.map(([id, sku]) => (
            <tr key={id}>
              <td>{sku.title}</td><td>{sku.label}</td><td className="number risk">{sku.available}</td>
            </tr>
          ))}</tbody>
        </Table>
      ) : <EmptyState title={copy.stockEmpty} />}</LoadBoundary>
      <div className="actions"><Link className="text-link" to={destinations.products}>{copy.goStock}</Link></div>
    </Dialog>
  )
}
