/** 店铺运费主入口。与资质开关分开读取和刷新，不影响已成交金额。 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import LoadBoundary from '../../components/LoadBoundary'
import Notice from '../../components/Notice'
import PageHeader from '../../components/PageHeader'
import { common } from '../../i18n/common'
import { freightService } from '../../services/freight'
import FreightForm from './components/FreightForm'
import { copy } from './copy'
import './freight.css'

/** 保存成功以响应版本重建规则；读取失败时不允许使用过时快照继续保存。 */
export default function FreightPage() {
  const client = useQueryClient()
  const [saved, setSaved] = useState(false)
  const query = useQuery({ queryKey: ['freight'], queryFn: freightService.get })
  return (
    <>
      <PageHeader title={common.routes.freight} description={copy.intro}
        refreshing={query.isFetching} onRefresh={() => void query.refetch()} />
      {saved && <Notice tone="success">{copy.saved}</Notice>}
      <LoadBoundary query={query}>{data =>
        <FreightForm key={data.revision} data={data} onEdit={() => setSaved(false)} onSaved={next => {
          client.setQueryData(['freight'], next)
          setSaved(true)
          window.scrollTo({ top: 0 })
        }} />
      }</LoadBoundary>
    </>
  )
}
