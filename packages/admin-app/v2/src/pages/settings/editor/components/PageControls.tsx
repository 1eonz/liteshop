/** 页面管理与发布操作。只有当前页已保存、内容非空时，才提供可用的发布按钮。 */
import type { StorePagesResponse } from '@liteshop/shared-types'
import Button from '../../../../components/Button'
import Notice from '../../../../components/Notice'
import { editorCopy as copy } from '../copy'
import { validPageName } from '../pages'
import type usePageWrites from '../usePageWrites'
import type { EditorPrompt } from './EditorConfirm'

/** 输入框与页面选择均由编辑会话控制，按钮只发起请求，不修改布局或服务端基准。 */
interface PageControlsProps {
  data: StorePagesResponse
  pageId?: number
  name: string
  dirty: boolean
  busy: boolean
  deleted: boolean
  hasContent: boolean
  writes: ReturnType<typeof usePageWrites>
  reloadError: Error | null
  onName: (value: string) => void
  onRequest: (prompt: EditorPrompt) => void
}

/** 同一时刻优先显示错误和脏稿状态，禁止晚到的成功文案使未保存内容看起来已生效。 */
function draftStatus(props: PageControlsProps) {
  const { pageId, name, dirty, writes, deleted } = props
  if (writes.pending) return copy.saving
  if (writes.failure) return dirty ? copy.unsaved : undefined
  if ((name || pageId) && !validPageName(name)) return copy.invalidName
  if (dirty) return pageId ? copy.dirty : copy.fresh
  if (writes.completed) return copy.completed[writes.completed]
  if (deleted) return copy.completed.DELETE
  return pageId ? copy.synced : copy.fresh
}

/** 当前和上一发布版本独立于正在编辑的方案，按真实快照提供撤回和回退入口。 */
export default function PageControls(props: PageControlsProps) {
  const { data, pageId, name, dirty, hasContent, writes, reloadError, onName, onRequest } = props
  const { published, previous, pages } = data
  const disabled = writes.disabled || writes.locked
  const frozen = writes.locked || props.busy || !!reloadError
  const invalid = !validPageName(name) && (!!name || !!pageId)
  const status = draftStatus(props)
  const homeName = pages.find(page => page.pageId === published?.pageId)?.name

  return <>
    <div className="studio-toolbar spread">
      <div className="row studio-page">
        <label className="field">{copy.pages}
          <select value={pageId ?? ''} disabled={frozen || !pages.length}
            onChange={event => onRequest({ kind: 'switch', pageId: Number(event.target.value) })}>
            {!pageId && <option disabled value="">{copy.local}</option>}
            {pages.map(page => <option key={page.pageId} value={page.pageId}>{page.name}</option>)}
          </select>
        </label>
        <label className="field">{copy.name}
          <input value={name} disabled={frozen} aria-invalid={invalid} onChange={event => onName(event.target.value)} />
        </label>
        <Button disabled={frozen || !pageId || pages.length >= 20} onClick={() => onRequest({ kind: 'switch' })}>
          {copy.newPage}
        </Button>
        <Button variant="primary" disabled={disabled || !writes.canSave} onClick={writes.save}>
          {pageId ? copy.save : copy.create}
        </Button>
        {pageId && pageId !== published?.pageId && <Button disabled={disabled} variant="outline-danger"
          onClick={() => onRequest({ kind: 'DELETE' })}>{copy.delete}</Button>}
      </div>
      <div className="row">
        <Button disabled={disabled || !pageId || dirty || !hasContent}
          onClick={() => onRequest({ kind: 'PUBLISH' })}>{copy.publish}</Button>
        {previous && <Button disabled={disabled} onClick={() => onRequest({ kind: 'RESTORE' })}>{copy.restore}</Button>}
        {published && <Button disabled={disabled} onClick={() => onRequest({ kind: 'WITHDRAW' })}>{copy.withdraw}</Button>}
      </div>
    </div>
    <div className="studio-message row" role="status">
      <span className="badge">{copy.version} {data.revision}</span>
      <span>{published ? copy.home + ' · ' + homeName + ' · ' + copy.publishedVersion + ' ' + published.revision : copy.fixedHome}</span>
      {status && <span className={invalid ? 'risk' : 'accent'}>{status}</span>}
      {pages.length >= 20 && <span>{copy.limitPages}</span>}
      {!hasContent && <span>{copy.noContent}</span>}
      {hasContent && dirty && !!pageId && <span>{copy.unsavedHome}</span>}
    </div>
    {(writes.failure || reloadError) && <div className="studio-toolbar row">
      <Notice error={reloadError ?? writes.error} tone="risk">
        {writes.failure && <p>{copy[writes.failure]}</p>}
        {reloadError && <p>{copy.reloadFailed}</p>}
      </Notice>
      {writes.failure === 'unknown' && <Button disabled={writes.disabled} onClick={writes.retry}>{copy.retry}</Button>}
      <Button disabled={props.busy} onClick={() => onRequest({ kind: 'reload' })}>{copy.reload}</Button>
    </div>}
  </>
}
