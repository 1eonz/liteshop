/** 商品工作区负责条件查询、列表与批次详情组装，经营判断和库存明细由服务端给出。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { RecallResponse } from '@liteshop/shared-types'
import { Search } from 'lucide-react'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import LoadBoundary from '../../components/LoadBoundary'
import Notice from '../../components/Notice'
import PageHeader from '../../components/PageHeader'
import Pagination from '../../components/Pagination'
import usePagination, { useFilter } from '../../hooks/usePagination'
import { common } from '../../i18n/common'
import { departmentName } from '../../i18n/status'
import { productService } from '../../services/products'
import AffectedDialog from './components/AffectedDialog'
import InventoryDialog from './components/InventoryDialog'
import ProductTable from './components/ProductTable'
import { productCopy as copy } from './copy'
import './products.css'

/** 商品名只参与本次请求，类目枚举可从地址栏恢复。 */
export default function ProductsPage() {
  const paging = usePagination()
  const { page, size } = paging
  const { selected: department, select } = useFilter('department', departmentName)
  const [draft, setDraft] = useState('')
  const [q, setQuery] = useState('')
  const [productId, setProductId] = useState<string>()
  const [recalled, setRecalled] = useState<RecallResponse>()
  const [updated, setUpdated] = useState<string>()
  const query = useQuery({
    queryKey: ['products', department, q, page, size],
    queryFn: () => productService.list({ department, q, page, size }),
  })
  const selected = query.data?.list.find(product => product.id === productId)

  /** 显式搜索避免每次键入都把中间文本发给后端。 */
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const keyword = draft.trim()
    if (keyword === q && page === 1) void query.refetch()
    paging.setPage(1)
    setUpdated(undefined)
    setQuery(keyword)
  }

  /** 清除关键词和分类，回到完整列表第一页。 */
  function clear() {
    setDraft('')
    setQuery('')
    setUpdated(undefined)
    select('')
    paging.setPage(1)
  }

  return (
    <>
      <PageHeader title={common.routes.products} description={copy.intro}
        refreshing={query.isFetching} onRefresh={() => void query.refetch()} />
      <section className="surface">
        <form className="toolbar product-filters" onSubmit={search} role="search" autoComplete="off">
          <label className="row">{copy.department}
            <select value={department ?? ''} onChange={event => {
              paging.setPage(1)
              setUpdated(undefined)
              select(event.target.value)
            }}>
              <option value="">{common.selectAll}</option>
              {Object.entries(departmentName).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <div className="row">
            <input type="search" maxLength={64} aria-label={copy.keyword} placeholder={copy.placeholder}
              value={draft} onChange={event => setDraft(event.target.value)} />
            <Button type="submit" variant="primary"><Search aria-hidden />{copy.search}</Button>
            <Button onClick={clear} disabled={!draft && !q && !department}>{common.reset}</Button>
          </div>
        </form>
        {updated && <Notice tone="success">{updated} · {copy.updated}</Notice>}
        <LoadBoundary query={query}>{result => (
          <>
            {result.list.length ? (
              <ProductTable products={result.list} syncing={query.isFetching}
                onOpen={setProductId} onRefresh={() => void query.refetch()}
                onPublished={value => {
                  setUpdated(value.title)
                  void query.refetch()
                }} />
            ) : <EmptyState title={result.total ? common.overflow : copy.empty} />}
            <Pagination total={result.total} paging={paging} />
          </>
        )}</LoadBoundary>
      </section>
      {selected && !query.isError && <InventoryDialog product={selected} syncing={query.isFetching}
        onClose={() => setProductId(undefined)} onRefresh={() => void query.refetch()} onRecalled={setRecalled} />}
      {recalled && <AffectedDialog result={recalled} onClose={() => setRecalled(undefined)} />}
    </>
  )
}
