/** 列表与详情共用局部加载和错误处理，首载与手动刷新有不同的占位行为。 */
import type { ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { common } from '../i18n/common'
import Button from './Button'
import Notice from './Notice'

/** 使用泛型透传契约结果，避免组件强制断言未加载的数据。 */
interface LoadBoundaryProps<T> {
  query: UseQueryResult<T>
  children: (value: T) => ReactNode
}

/** 刷新失败时隐藏过期的操作入口和敏感信息，保留显式重试。 */
export default function LoadBoundary<T>({ query, children }: LoadBoundaryProps<T>) {
  if (query.isError) {
    return (
      <div className="state-block">
        <Notice error={query.error} />
        {/* 详情页和弹窗可能各自触发同一读取。同一帧内重试也只等待当前在途结果。 */}
        <Button busy={query.isFetching} onClick={() => void query.refetch({ cancelRefetch: false })}>{common.retry}</Button>
      </div>
    )
  }

  if (query.isPending) {
    return (
      <div role="progressbar" aria-label={common.loading} className="skeleton">
        <i /><i /><i />
      </div>
    )
  }
  return <>{children(query.data)}</>
}
