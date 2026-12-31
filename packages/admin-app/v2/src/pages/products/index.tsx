/** 商品工作区负责条件查询、列表与批次详情组装，经营判断和库存明细由服务端给出。 */
import { useContext, useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { AdminProductResponse, RecallResponse } from '@liteshop/shared-types'
import { Plus, Search } from 'lucide-react'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import LoadBoundary from '../../components/LoadBoundary'
import Notice from '../../components/Notice'
import PageHeader from '../../components/PageHeader'
import Pagination from '../../components/Pagination'
import { useFilter } from '../../hooks/usePagination'
import { common } from '../../i18n/common'
import { departmentName } from '../../i18n/status'
import { productService } from '../../services/products'
import { AccessContext, usePermission } from '../../features/session/access'
import { PRODUCT_KEYWORD_LIMIT } from '../../features/products/search'
import useProductSearch from '../../features/products/useProductSearch'
import CategoryDialog from './components/CategoryDialog'
import ProductDialog from './components/ProductDialog'
import AffectedDialog from './components/AffectedDialog'
import InventoryDialog from './components/InventoryDialog'
import ProductTable from './components/ProductTable'
import { productCopy as copy } from './copy'
import './products.css'

/** 商品名只参与本次请求，类目枚举可从地址栏恢复。 */
export default function ProductsPage() {
  const { selected: department, select } = useFilter('department', departmentName)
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
  const search = useProductSearch({ department, categoryId, archived, lowStock })
  const { query, paging } = search
  const filtered = Boolean(search.hasKeyword || department || archived || lowStock || category)

  const selected = query.data?.list.find(product => product.id === productId)

  /** 过滤表单和页眉可同时重读，已有查询就等它完成，避免连点触发重复网络调用。 */
  function refresh() {
    void groups.refetch({ cancelRefetch: false })
    void query.refetch({ cancelRefetch: false })
  }

  /** 保存后按原筛选回读；即使新草稿不在当前页也显示结果。 */
  function saved(value: AdminProductResponse) {
    setEditing(undefined)
    setUpdated(value.title)
    void query.refetch()
  }

  /** 显式搜索避免每次键入都把中间文本发给后端。 */
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    search.submit(event)
    setUpdated(undefined)
  }

  /** 清除关键词和分类，回到完整列表第一页。 */
  function clear() {
    search.clearKeyword()
    setUpdated(undefined)
    setCategory('')
    setArchived(false)
    setLowStock(false)
    select('')
  }

  return (
    <>
      <PageHeader title={common.routes.products} description={copy.intro}
        refreshing={query.isFetching || groups.isFetching} onRefresh={refresh}
        actions={canEdit && <>
          <Button disabled={!groups.isSuccess} onClick={() => setGroupsOpen(true)}>{copy.manage}</Button>
          <Button variant="primary" disabled={!groups.isSuccess} onClick={() => setEditing('new')}>
            <Plus aria-hidden />{copy.create}
          </Button>
        </>} />
      <section className="surface">
        <Notice error={groups.error} />
        {/* 上级类目在前，切换时清空失效的下级分类。只有关键词需要按回车或点击搜索。 */}
        <form className="product-filters" onSubmit={submitSearch} role="search" autoComplete="off">
          <label className="field">{copy.department}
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
          <label className="field">{copy.category}
            <select value={categoryId ?? ''} onChange={event => {
              setCategory(event.target.value)
              paging.setPage(1)
            }}>
              <option value="">{common.selectAll}</option>
              {categories.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
          </label>
          <div className="product-options">
            <label className="check-line"><input type="checkbox" checked={lowStock} disabled={archived}
              onChange={event => { setLowStock(event.target.checked); paging.setPage(1) }} />{copy.onlyLow}</label>
            <label className="check-line"><input type="checkbox" checked={archived} onChange={event => {
              setArchived(event.target.checked)
              setLowStock(false)
              paging.setPage(1)
            }} />{copy.onlyArchived}</label>
          </div>
          <div className="product-keyword">
            <label className="field">{copy.keyword}
              <input type="search" maxLength={PRODUCT_KEYWORD_LIMIT} placeholder={copy.placeholder}
                value={search.draft} onChange={event => search.setDraft(event.target.value)} />
            </label>
            <Button type="submit" title={copy.search} busy={search.busy}>
              {!search.busy && <Search aria-hidden />}<span>{copy.search}</span>
            </Button>
            <Button variant="text" onClick={clear} disabled={!search.draft && !filtered}>{common.reset}</Button>
          </div>
        </form>
        {updated && <Notice tone="success">{updated} · {copy.updated}</Notice>}
        <LoadBoundary query={query}>{result => (
          <>
            {result.list.length ? (
              <ProductTable products={result.list} categories={categories} groupsReady={groups.isSuccess} syncing={query.isFetching}
                onOpen={setProductId} onRefresh={() => void query.refetch()}
                onEdit={setEditing} onPublished={saved} />
            ) : <EmptyState title={result.total ? common.overflow : copy.empty}>
              {!result.total && filtered && <Button onClick={clear}>{common.clearFilters}</Button>}
            </EmptyState>}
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
