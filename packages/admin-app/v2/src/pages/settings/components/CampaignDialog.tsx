/** 门店活动维护。列表与创建互相独立，确认暂停时仍核对开窗时的修订号。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus, RefreshCw } from 'lucide-react'
import type { CampaignCreate, CampaignResponse, CampaignUpdate } from '@liteshop/shared-types'
import Button from '../../../components/Button'
import Dialog from '../../../components/Dialog'
import LoadBoundary from '../../../components/LoadBoundary'
import Pagination from '../../../components/Pagination'
import Table from '../../../components/Table'
import WriteDialog from '../../../features/operations/WriteDialog'
import usePagination from '../../../hooks/usePagination'
import { common } from '../../../i18n/common'
import { campaignService } from '../../../services/campaigns'
import { formatPrice, formatTime } from '../../../utils/format'
import { campaignCopy as copy, campaignTerms } from '../campaign'

/** 退出时由父层卸载全部活动状态。 */
interface CampaignDialogProps {
  onClose: () => void
}

/** 成功回调只触发一次刷新，避免保存后重发创建请求。 */
interface CampaignFormProps extends CampaignDialogProps {
  onSuccess: () => void
}

/** 先校验日历和满减门槛。切换类型时清空不同单位的值。 */
function CampaignForm({ onClose, onSuccess }: CampaignFormProps) {
  const [kind, setKind] = useState<CampaignCreate['kind']>('FIXED')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [threshold, setThreshold] = useState('')
  const [value, setValue] = useState('')
  const invalidDate = !!(start && end && end <= start)
  const invalidTerms = kind === 'FULL_REDUCTION' && !!value && Number(threshold) <= Number(value)
  return <WriteDialog title={copy.create} disabled={invalidDate || invalidTerms} perform={campaignService.create}
    read={form => campaignTerms(kind, form)} onSuccess={onSuccess} onClose={onClose}>
    <label className="field">{copy.name}<input name="name" required maxLength={40} /></label>
    <label className="field">{copy.kind}
      <select value={kind} onChange={event => {
        const selected = (['FIXED', 'PERCENT', 'FULL_REDUCTION'] as const)[event.target.selectedIndex]
        if (selected) { setKind(selected); setValue('') }
      }}>
        {Object.entries(copy.kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <div className="form-grid">
      <label className="field">{copy.threshold}
        <input type="number" min={0} max={2147483647} name="thresholdCents" required
          value={threshold} onChange={event => setThreshold(event.target.value)} />
      </label>
      <label className="field">{kind === 'PERCENT' ? copy.rate : copy.value}
        <input type="number" min={1} max={kind === 'PERCENT' ? 9999 : 2147483647} name="value" required
          value={value} onChange={event => setValue(event.target.value)} />
      </label>
    </div>
    {invalidTerms && <p role="alert" className="risk">{copy.invalidValue}</p>}
    <label className="field">{copy.limit}<input name="limit" type="number" required min={1} max={1000000} /></label>
    <label className="field">{copy.start}<input name="startsAt" type="datetime-local" required
      value={start} onChange={event => setStart(event.target.value)} /></label>
    <label className="field">{copy.end}<input name="endsAt" type="datetime-local" required
      value={end} onChange={event => setEnd(event.target.value)} /></label>
    {invalidDate && <p role="alert" className="risk">{copy.invalidDate}</p>}
  </WriteDialog>
}

/** 领取、订单占用和核销独立展示，状态只代表是否启用，实际期限单独列示。 */
export default function CampaignDialog({ onClose }: CampaignDialogProps) {
  const paging = usePagination()
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState<CampaignResponse>()
  const [saved, setSaved] = useState(false)
  const query = useQuery({ queryKey: ['campaigns', paging.page, paging.size],
    queryFn: () => campaignService.list(paging.page, paging.size) })
  /** 新活动在首页定位，状态切换留在当前页。 */
  function done() {
    if (creating && paging.page !== 1) paging.setPage(1)
    else void query.refetch()
    setSelected(undefined)
    setCreating(false)
    setSaved(true)
  }
  return <Dialog title={copy.title} onClose={onClose} wide>
    <div className="spread">
      <Button variant="primary" onClick={() => { setCreating(true); setSaved(false) }}><Plus aria-hidden />{copy.create}</Button>
      <Button disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw aria-hidden />{common.refresh}</Button>
    </div>
    <p className="muted">{copy.scope}</p>
    {saved && <p role="status">{copy.saved}</p>}
    <LoadBoundary query={query}>{data => <>
      {!data.list.length ? <p>{data.total ? common.overflow : copy.empty}</p> : <Table label={copy.title} actionColumn>
        <thead><tr><th>{copy.name}</th><th>{copy.rule}</th><th>{copy.term}</th><th>{copy.limit}</th>
          <th>{copy.usage}</th><th>{common.action}</th></tr></thead>
        <tbody>{data.list.map(item => <tr key={item.id}>
          <td>{item.name}<p>{copy.kinds[item.kind]} · {item.active ? copy.active : copy.inactive}</p></td>
          <td>{formatPrice(item.thresholdCents)} / {item.kind === 'PERCENT' ? item.value / 100 + '%' : formatPrice(item.value)}</td>
          <td>{formatTime(item.startsAt)}<p>{formatTime(item.endsAt)}</p></td>
          <td>{item.limit}</td><td>{item.claimed} / {item.reserved} / {item.used}</td>
          <td><Button disabled={query.isFetching} onClick={() => { setSelected(item); setSaved(false) }}>
            {item.active ? copy.stop : copy.enable}
          </Button></td>
        </tr>)}</tbody>
      </Table>}
      <Pagination paging={paging} total={data.total} />
    </>}</LoadBoundary>
    {creating && <CampaignForm onClose={() => setCreating(false)} onSuccess={done} />}
    {selected && <WriteDialog title={selected.active ? copy.stop : copy.enable}
      read={() => ({ active: !selected.active, revision: selected.revision })}
      perform={(body: CampaignUpdate, id) => campaignService.update(selected.id, body, id)}
      onClose={() => setSelected(undefined)} onSuccess={done}>
      <strong>{selected.name}</strong><p>{formatTime(selected.startsAt)} – {formatTime(selected.endsAt)}</p>
    </WriteDialog>}
  </Dialog>
}
