/** 自研分页器使用后端全量总数，空记录时不呈现不可用的页码按钮。 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { common } from '../i18n/common'
import type usePagination from '../hooks/usePagination'
import { PAGE_SIZES } from '../hooks/paging'
import Button from './Button'

/** total 为整个筛选结果的条数，paging 为当前列表与接口共用的分页状态。 */
interface PaginationProps {
  total: number
  paging: ReturnType<typeof usePagination>
}

/** 末页记录在处理后可能被移出筛选，此时只提供回到第一页的操作。 */
export default function Pagination({ total, paging }: PaginationProps) {
  const { page, size, setPage, changeSize } = paging
  const pages = Math.ceil(total / size)
  // 末页记录被处理完时总数可能同步归零。即使没有筛选项也须能回第一页，避免刷新一直查空页。
  if (!total && page === 1) return null
  if (page > pages) {
    return <Button onClick={() => setPage(1)}>{common.first}</Button>
  }
  return (
    <nav className="pager" aria-label={common.pages}>
      <span>{common.total(total)}</span>
      <select aria-label={common.pageSize} value={size} onChange={event => changeSize(Number(event.target.value))}>
        {PAGE_SIZES.map(n => <option value={n} key={n}>{common.count(n)}</option>)}
      </select>
      <Button aria-label={common.previous} disabled={page <= 1} className="icon-button"
        onClick={() => setPage(page - 1)}><ChevronLeft aria-hidden /></Button>
      <span className="numeric" aria-live="polite">{common.page(page, pages)}</span>
      <Button aria-label={common.next} disabled={page >= pages} className="icon-button"
        onClick={() => setPage(page + 1)}><ChevronRight aria-hidden /></Button>
    </nav>
  )
}
