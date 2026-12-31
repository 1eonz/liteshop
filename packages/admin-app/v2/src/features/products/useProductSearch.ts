/** 商品维护和采购选品的查询入口。关键词仅在组件内保存，库存写入仍由各自页面控制。 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ApiRequest } from '@liteshop/shared-types'
import usePagination from '../../hooks/usePagination'
import { productService } from '../../services/products'
import { productSearchIntent } from './search'

/** 页面提供自己的业务筛选，关键词与分页统一由本 Hook 管理。 */
type ProductFilters = Omit<NonNullable<ApiRequest<'listAdminProducts'>['query']>, 'page' | 'size' | 'q'>

/** 输入草稿和已提交词分开保存。每种条件独立缓存，旧结果晚到只更新它自己的查询。 */
export default function useProductSearch(filters: ProductFilters) {
  const paging = usePagination()
  const [draft, setDraft] = useState('')
  const [q, setQuery] = useState('')
  const params = { ...filters, page: paging.page, size: paging.size, q }
  const query = useQuery({ queryKey: ['products', params], queryFn: () => productService.list(params) })
  const intent = productSearchIntent(draft, q, paging.page, query.isFetching)

  /** 按回车和点搜索共用入口。按键触发过快时，仍由查询库合并同一帧内的重读。 */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (intent.action === 'wait') return
    if (intent.action === 'refresh') {
      void query.refetch({ cancelRefetch: false })
      return
    }
    paging.setPage(1)
    setQuery(intent.keyword)
  }

  /** 清空输入及已生效的词，不重置门店、岗位或用户选择的页容量。 */
  function clearKeyword() {
    setDraft('')
    setQuery('')
    paging.setPage(1)
  }

  return {
    draft, setDraft, paging, query, submit, clearKeyword,
    busy: intent.action === 'wait',
    hasKeyword: Boolean(q),
  }
}
