/** 所有发布与保存共用一把写锁。冲突与结果未知分开处理，不能把后台其他人的新版本自动套在旧稿上。 */
import { useEffect, useRef, useState } from 'react'
import type { StoreLayout, StorePagesResponse, StorePagesUpdate } from '@liteshop/shared-types'
import { useQueryClient } from '@tanstack/react-query'
import useDebounceAction from '../../../hooks/useDebounceAction'
import { outcomeUnknown } from '../../../hooks/writeIntent'
import { RequestError } from '../../../services/http/protocol'
import { storePagesService } from '../../../services/storePages'
import { matchesReceipt, saveBody, validPageName } from './pages'

/** 操作仅关联本次页面和服务端版本。自动保存不创建新页面。 */
interface PageWriteOptions {
  queryKey: readonly string[]
  data: StorePagesResponse
  pageId?: number
  name: string
  blocks: StoreLayout
  dirty: boolean
  paused: boolean
  onAccepted: () => void
  onCreated: (id: number) => void
  onDeleted: (id?: number) => void
}

/** 结果未知时只允许重试原请求；旧版本、资源丢失和撤权只能主动重读，不隐式覆盖。 */
export default function usePageWrites(options: PageWriteOptions) {
  const { queryKey, data, pageId, name, blocks, dirty, paused, onCreated, onDeleted } = options
  const client = useQueryClient()
  const [completed, setCompleted] = useState<StorePagesUpdate['action']>()
  const [failure, setFailure] = useState<'conflict' | 'unknown' | 'rejected'>()
  const submitted = useRef<StorePagesUpdate>()
  const writing = useDebounceAction({
    perform: storePagesService.update,
    onSuccess: next => {
      const body = submitted.current
      if (!body || !matchesReceipt(data, body, next)) {
        setFailure('conflict')
        return
      }
      // 接受服务端原子快照，保存和新建不重建编辑器，以保留历史及选中项。
      client.setQueryData(queryKey, next)
      options.onAccepted()
      if (body.action === 'CREATE') onCreated(next.revision)
      if (body.action === 'DELETE') onDeleted(next.pages[0]?.pageId)
      submitted.current = undefined
      setCompleted(body.action)
      setFailure(undefined)
    },
    onError: error => {
      if (outcomeUnknown(error)) setFailure('unknown')
      else if (error instanceof RequestError && [403, 404, 409].includes(error.status)) setFailure('conflict')
      else setFailure('rejected')
    },
  })
  const locked = failure === 'unknown' || failure === 'conflict'
  const canSave = validPageName(name) && (pageId ? dirty : data.pages.length < 20)
  const disabled = writing.disabled || paused

  /** 写锁期间不改待重试的请求体。只在响应明确拒绝后允许重新组织输入。 */
  function submit(body: StorePagesUpdate) {
    if (writing.disabled || (locked && body !== submitted.current)) return
    submitted.current = body
    setCompleted(undefined)
    setFailure(undefined)
    writing.run(body)
  }

  /** 保存时捕获当前页及有效快照，重试走独立入口，不能从变动后的页面重建正文。 */
  function save() {
    if (disabled || locked || !canSave) return
    submit(saveBody(data.revision, pageId, name, blocks))
  }

  /** 传回同一对象，useDebounceAction 会沿用原意图标识，防止重复发布或重复建页。 */
  function retry() {
    if (submitted.current && failure === 'unknown') submit(submitted.current)
  }

  // 计时起点是首次出现脏稿，后续连续操作更新快照但不延后保存。关窗、切页、失败或确认中停止计时。
  const latestSave = useRef(save)
  useEffect(() => { latestSave.current = save })
  const automatic = !!pageId && canSave && !disabled && !failure
  useEffect(() => {
    if (!automatic) return
    const timer = window.setInterval(() => latestSave.current(), 30_000)
    return () => window.clearInterval(timer)
  }, [automatic])

  return { save, submit, retry, completed, failure, locked, canSave, disabled, pending: writing.pending, error: writing.error }
}
