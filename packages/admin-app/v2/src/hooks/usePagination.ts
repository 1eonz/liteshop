/** 翻页只作用于当前列表，筛选切换时回到第一页。 */
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { readPageSize, safeFilter, savePageSize } from './paging'

/** 返回契约查询所需的页码与条数，页码从 1 开始。 */
export default function usePagination() {
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(readPageSize)

  /** 改变页容量后上一页偏移不再适用。 */
  function changeSize(next: number) {
    savePageSize(next)
    setSize(next)
    setPage(1)
  }

  return { page, size, setPage, changeSize }
}

/** 仅将受支持的分类或状态写入地址栏。关键词和工单说明留在内存。 */
export function useFilter<Key extends string>(name: string, labels: Record<Key, string>) {
  const [params, setParams] = useSearchParams()
  const selected = safeFilter(params.get(name), labels)

  /** replace 避免历史回退逐一重放筛选，未知值回归全部。 */
  function select(value: string) {
    const next = safeFilter(value, labels)
    setParams(next ? { [name]: next } : {}, { replace: true })
  }

  return { selected, select }
}
