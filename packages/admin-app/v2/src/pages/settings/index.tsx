/** 门店资料和范围设置共享一次读取。保存后使用服务端返回的修订号替换旧表单。 */
import { lazy, Suspense, useState } from 'react'
import { PanelsTopLeft, Ticket } from 'lucide-react'
import { campaignCopy } from './campaign'
import CampaignDialog from './components/CampaignDialog'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '../../components/Button'
import { usePermission } from '../../features/session/access'
import { formatTime } from '../../utils/format'
import ProfileDialog from './components/ProfileDialog'
import LoadBoundary from '../../components/LoadBoundary'
import Notice from '../../components/Notice'
import PageHeader from '../../components/PageHeader'
import { common } from '../../i18n/common'
import { modeName } from '../../i18n/status'
import { settingsService } from '../../services/settings'
import SettingsForm from './components/SettingsForm'
import { copy } from './copy'
import './settings.css'

const settingsKey = ['settings'] as const
// 仅在进入装修时加载拖拽、编辑历史和预览素材，不拖慢日常开关操作。
const StoreEditor = lazy(() => import('./editor'))

/** 403 与 409 均不自动重试。先用最新配置替换冲突表单，再等待运营人员重新选择。 */
export default function SettingsPage() {
  const client = useQueryClient()
  const canEditProfile = usePermission('PROFILE')
  const canDesign = usePermission('SETTINGS')
  const [editing, setEditing] = useState(false)
  const [campaigns, setCampaigns] = useState(false)
  const [profile, setProfile] = useState(false)
  const settings = useQuery({ queryKey: settingsKey, queryFn: settingsService.get })
  const [message, setMessage] = useState<'profileSaved' | 'saved' | 'conflict' | 'reloading' | 'forbidden'>()

  /** 读取失败时展示查询错误，不能暗示已完成最新版本确认。 */
  function resolveConflict(status: 403 | 409) {
    const hint = status === 403 ? 'forbidden' : 'conflict'
    setMessage('reloading')
    void settings.refetch().then(result => setMessage(result.isSuccess ? hint : undefined))
  }

  return (
    <>
      <PageHeader title={common.routes.settings} description={copy.intro}
        refreshing={settings.isFetching} onRefresh={() => void settings.refetch()} />
      <LoadBoundary query={settings}>{data => (
        <div className="stack">
          {canDesign && <div className="spread surface toolbar">
            <div><h2>{copy.storefront}</h2><p className="muted">{copy.layoutHint}</p></div>
            <Button variant="primary" onClick={() => setEditing(true)}><PanelsTopLeft aria-hidden />{copy.editor}</Button>
            <Button onClick={() => setCampaigns(true)}><Ticket aria-hidden />{campaignCopy.title}</Button>
          </div>}
          {canDesign && campaigns && <CampaignDialog onClose={() => setCampaigns(false)} />}
          {message && <Notice tone={message === 'saved' || message === 'profileSaved' ? 'success' : 'risk'}>{copy[message]}</Notice>}
          <div className="settings-grid">
            {/* 自然失效不一定变更修订号，许可变化同样需要丢弃旧草稿。 */}
            <SettingsForm key={[data.revision, data.privateAllowed, data.otcAllowed].join('-')} settings={data} syncing={settings.isFetching}
              onChange={() => setMessage(undefined)} onConflict={resolveConflict}
              onSaved={next => {
                client.setQueryData(settingsKey, next)
                setMessage('saved')
              }} />
            <section className="surface padded stack">
              <div className="spread">
                <h2>{copy.identity}</h2>
                {canEditProfile && <Button onClick={() => setProfile(true)}>{copy.edit}</Button>}
              </div>
              <dl className="facts">
                <dt>{copy.name}</dt><dd>{data.name}</dd>
                <dt>{copy.code}</dt><dd>{data.code}</dd>
                <dt>{copy.payment}</dt><dd>{modeName[data.paymentMode]}</dd>
                <dt>{copy.support}</dt><dd>{data.customerPhone || common.noValue}</dd>
                <dt>{copy.qualification}</dt><dd>{data.qualification || common.noValue}</dd>
                <dt>{copy.notice}</dt><dd>{data.pharmacyNotice || common.noValue}</dd>
                <dt>{copy.privateUntil}</dt><dd>{data.privateUntil ? formatTime(data.privateUntil) : common.noValue}</dd>
                <dt>{copy.otcUntil}</dt><dd>{data.otcUntil ? formatTime(data.otcUntil) : common.noValue}</dd>
                <dt>{copy.revision}</dt><dd className="numeric">{data.revision}</dd>
              </dl>
            </section>
          </div>
        </div>
      )}</LoadBoundary>
      {editing && canDesign && settings.data && <Suspense fallback={<p role="status">{common.loading}</p>}>
        <StoreEditor key={settings.data.code} shop={settings.data.name} shopCode={settings.data.code}
          onClose={() => setEditing(false)} />
      </Suspense>}
      {profile && canEditProfile && <ProfileDialog onClose={() => setProfile(false)} onSaved={() => {
        setProfile(false)
        setMessage('profileSaved')
        void settings.refetch()
        void client.invalidateQueries({ queryKey: ['access'] })
      }} />}
    </>
  )
}
