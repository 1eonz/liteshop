/** 采购按规格选货，分仓按已有批号查账，二者仅按需加载当前已授权的商品页。 */
import { Search } from 'lucide-react'
import Button from '../../../components/Button'
import EmptyState from '../../../components/EmptyState'
import LoadBoundary from '../../../components/LoadBoundary'
import Pagination from '../../../components/Pagination'
import { PRODUCT_KEYWORD_LIMIT } from '../../../features/products/search'
import useProductSearch from '../../../features/products/useProductSearch'
import { common } from '../../../i18n/common'
import { supplyCopy as copy } from './copy'

/** 返回选中规格或批次的实际编号与展示名称，展示名称不参与提交。 */
interface ProductPickerProps {
  batch?: boolean
  onChoose: (id: string, title: string) => void
}

/** 搜索词仅在内存里使用。点击规格时保留可确认的商品名、规格和批号。 */
export default function ProductPicker({ batch, onChoose }: ProductPickerProps) {
  const search = useProductSearch({ archived: false })
  const { query, paging } = search
  return <>
    <form className="row" autoComplete="off" onSubmit={search.submit}>
      <label className="field">{copy.keyword}<input type="search" value={search.draft} maxLength={PRODUCT_KEYWORD_LIMIT}
        onChange={event => search.setDraft(event.target.value)} /></label>
      <Button type="submit" busy={search.busy}>{!search.busy && <Search aria-hidden />}{copy.search}</Button>
      <Button disabled={!search.draft && !search.hasKeyword} onClick={search.clearKeyword}>{common.reset}</Button>
    </form>
    <LoadBoundary query={query}>{data => <>
      {!data.list.length && <EmptyState title={data.total ? common.overflow : copy.empty}>
        {!data.total && search.hasKeyword && <Button onClick={search.clearKeyword}>{common.clearFilters}</Button>}
      </EmptyState>}
      {data.list.map(product => <section className="stack" key={product.id}>
        <h3>{product.title}</h3>
        {product.skus.map(sku => {
          const title = product.title + ' · ' + sku.label
          return <div className="row" key={sku.id}>
            {batch ? <>
              <span>{sku.label}</span>
              {!sku.batches.length && <span className="muted">{copy.noBatch}</span>}
              {sku.batches.map(lot => <Button key={lot.id}
                disabled={query.isFetching} onClick={() => onChoose(lot.id, title + ' · ' + lot.lotNo)}>{lot.lotNo}</Button>)}
            </> : <Button disabled={query.isFetching} onClick={() => onChoose(sku.id, title)}>{sku.label}</Button>}
          </div>
        })}
      </section>)}
      <Pagination paging={paging} total={data.total} />
    </>}</LoadBoundary>
  </>
}
