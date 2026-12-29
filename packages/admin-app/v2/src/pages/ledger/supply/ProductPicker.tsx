/** 采购按规格选货，分仓按已有批号查账，二者仅按需加载当前已授权的商品页。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import Button from '../../../components/Button'
import LoadBoundary from '../../../components/LoadBoundary'
import Pagination from '../../../components/Pagination'
import usePagination from '../../../hooks/usePagination'
import { productService } from '../../../services/products'
import { supplyCopy as copy } from './copy'

/** 返回选中规格或批次的实际编号与展示名称，展示名称不参与提交。 */
interface ProductPickerProps {
  batch?: boolean
  onChoose: (id: string, title: string) => void
}

/** 搜索词仅在内存里使用。点击规格时保留可确认的商品名、规格和批号。 */
export default function ProductPicker({ batch, onChoose }: ProductPickerProps) {
  const [keyword, setKeyword] = useState('')
  const [q, setQuery] = useState('')
  const paging = usePagination()
  const params = { page: paging.page, size: paging.size, q, archived: false }
  const result = useQuery({ queryKey: ['products', params], queryFn: () => productService.list(params) })
  return <>
    <form className="row" onSubmit={event => {
      event.preventDefault()
      setQuery(keyword.trim())
      paging.setPage(1)
    }}>
      <label className="field">{copy.keyword}<input value={keyword} maxLength={80}
        onChange={event => setKeyword(event.target.value)} /></label>
      <Button type="submit" disabled={result.isFetching}><Search aria-hidden />{copy.search}</Button>
    </form>
    <LoadBoundary query={result}>{data => <>
      {!data.list.length && <p>{copy.empty}</p>}
      {data.list.map(product => <section className="stack" key={product.id}>
        <h3>{product.title}</h3>
        {product.skus.map(sku => {
          const title = product.title + ' · ' + sku.label
          return <div className="row" key={sku.id}>
            {batch ? <>
              <span>{sku.label}</span>
              {!sku.batches.length && <span className="muted">{copy.noBatch}</span>}
              {sku.batches.map(lot => <Button key={lot.id}
                onClick={() => onChoose(lot.id, title + ' · ' + lot.lotNo)}>{lot.lotNo}</Button>)}
            </> : <Button onClick={() => onChoose(sku.id, title)}>{sku.label}</Button>}
          </div>
        })}
      </section>)}
      <Pagination paging={paging} total={data.total} />
    </>}</LoadBoundary>
  </>
}
