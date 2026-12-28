/** 商品工作区负责条件查询、列表与批次详情组装，经营判断和库存明细由服务端给出。 */
import { useContext, useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { AdminProductResponse, RecallResponse } from '@liteshop/shared-types'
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
import { AccessContext, usePermission } from '../../features/session/access'
import CategoryDialog from './components/CategoryDialog'
import ProductDialog from './components/ProductDialog'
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
  const access = useContext(AccessContext)
  const canEdit = usePermission('EDIT')
  const [groupsOpen, setGroupsOpen] = useState(false)
  const [editing, setEditing] = useState<AdminProductResponse | 'new'>()
  const [category, setCategory] = useState('')
  const [archived, setArchived] = useState(false)
  const [lowStock, setLowStock] = useState(false)
  const groups = useQuery({ queryKey: ['categories'], queryFn: productService.categories })
  const categories = (groups.data?.items ?? []).filter(item => !department || item.department === department)
  const categoryId = categories.find(item => item.id === category)?.id
  const params = { department, q, page, size, categoryId, archived, lowStock }
  const query = useQuery({ queryKey: ['products', params], queryFn: () => productService.list(params) })

  const selected = query.data?.list.find(product => product.id === productId)

  /** 商品与分类同步更新，避免以旧分组信息继续录入。 */
  function refresh() {
    void groups.refetch()
    void query.refetch()
  }

  /** 保存后按原筛选回读；即使新草稿不在当前页也显示结果。 */
  function saved(value: AdminProductResponse) {
    setEditing(undefined)
    setUpdated(value.title)
    void query.refetch()
  }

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
    setCategory('')
    setArchived(false)
    setLowStock(false)
    select('')
    paging.setPage(1)
  }

  return (
    <>
      <PageHeader title={common.routes.products} description={copy.intro}
        refreshing={query.isFetching || groups.isFetching} onRefresh={refresh} />
      <section className="surface">
        <div className="toolbar">
          <div className="row">
            <label className="row">{copy.category}
              <select value={categoryId ?? ''} onChange={event => {
                setCategory(event.target.value)
                paging.setPage(1)
              }}>
                <option value="">{common.selectAll}</option>
                {categories.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
              </select>
            </label>
            <label className="check-line"><input type="checkbox" checked={lowStock} disabled={archived}
              onChange={event => { setLowStock(event.target.checked); paging.setPage(1) }} />{copy.onlyLow}</label>
            <label className="check-line"><input type="checkbox" checked={archived} onChange={event => {
              setArchived(event.target.checked)
              setLowStock(false)
              paging.setPage(1)
            }} />{copy.onlyArchived}</label>
          </div>
          {canEdit && <div className="actions">
            <Button disabled={!groups.isSuccess} onClick={() => setGroupsOpen(true)}>{copy.manage}</Button>
            <Button variant="primary" disabled={!groups.isSuccess} onClick={() => setEditing('new')}>{copy.create}</Button>
          </div>}
        </div>
        <Notice error={groups.error} />
        <form className="toolbar product-filters" onSubmit={search} role="search" autoComplete="off">
          <label className="row">{copy.department}
            <select value={department ?? ''} onChange={event => {
              paging.setPage(1)
              setUpdated(undefined)
              setCategory('')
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
            <Button onClick={clear} disabled={!draft && !q && !department && !archived && !lowStock && !category}>{common.reset}</Button>
          </div>
        </form>
        {updated && <Notice tone="success">{updated} · {copy.updated}</Notice>}
        <LoadBoundary query={query}>{result => (
          <>
            {result.list.length ? (
              <ProductTable products={result.list} categories={categories} groupsReady={groups.isSuccess} syncing={query.isFetching}
                onOpen={setProductId} onRefresh={() => void query.refetch()}
                onEdit={setEditing} onPublished={saved} />
            ) : <EmptyState title={result.total ? common.overflow : copy.empty} />}
            <Pagination total={result.total} paging={paging} />
          </>
        )}</LoadBoundary>
      </section>
      {groupsOpen && canEdit && groups.data && <CategoryDialog items={groups.data.items}
        onClose={() => setGroupsOpen(false)} onRefresh={refresh} />}
      {editing && canEdit && groups.data && access && <ProductDialog key={access.shop} categories={groups.data.items}
        shop={access.shop} product={editing === 'new' ? undefined : editing}
        onSaved={saved} onClose={() => setEditing(undefined)} />}
      {selected && !query.isError && <InventoryDialog product={selected} syncing={query.isFetching}
        onClose={() => setProductId(undefined)} onRefresh={() => void query.refetch()} onRecalled={setRecalled} />}
      {recalled && <AffectedDialog result={recalled} onClose={() => setRecalled(undefined)} />}
    </>
  )
}
