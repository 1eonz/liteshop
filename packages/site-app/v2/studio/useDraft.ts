/** 编辑器仅主动保存。未决时锁定操作，旧窗口保存失败不丢失正在编辑的版本。 */
import { useState, useEffect, useRef } from 'react'
import { readProject } from '../src/site/schema'
import { type Draft, siteService } from './service'
import { initial, type History } from './model'
import { words } from './words'

/** 原稿与草稿分开保存。构建只接受和原稿完全相同的当前画布。 */
export function useDraft() {
  const [history, setHistory] = useState<History>()
  const [source, setSource] = useState<Draft>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const locked = useRef(false)
  const dirty = Boolean(history && JSON.stringify(source?.project) !== JSON.stringify(history.current.site))
  let invalid = ''
  if (history) {
    try {
      readProject(JSON.stringify(history.current.site))
    } catch (error) {
      invalid = error instanceof Error ? error.message : words.invalid
    }
  }
  /** 写锁同步生效。网络或版本错误后解除，允许先导出再重新读取。 */
  function run(task: () => Promise<void>) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setMessage('')
    void task()
      .catch((error) =>
        setMessage(error instanceof Error && !(error instanceof TypeError) ? error.message : words.failure),
      )
      .finally(() => {
        locked.current = false
        setBusy(false)
      })
  }
  /** 首次进入不需要二次确认，有修改时需明确放弃。 */
  function reload() {
    if (dirty && !window.confirm(words.discard)) return
    run(async () => {
      const latest = await siteService.load()
      setSource(latest)
      setHistory(initial(latest.project))
    })
  }
  /** 导入放入撤销栈，绝不自动保存至磁盘。 */
  function importDraft(file: File) {
    if (!history || !window.confirm(words.replace)) return
    run(async () => {
      const imported = initial(await siteService.importFile(file))
      setHistory({ ...imported, past: [...history.past.slice(-49), history.current] })
    })
  }
  /** 持久化成功才更新修订号，保留撤销能力。 */
  function save() {
    if (!source || !history || invalid || !dirty) return
    run(async () => {
      const result = await siteService.save({ revision: source.revision, project: history.current.site })
      setSource(result)
    })
  }
  /** 固定的本机构建命令不会向任何环境发布。 */
  function build() {
    if (!source || dirty || invalid) return
    run(async () => {
      await siteService.build(source.revision)
      setMessage(words.ready)
    })
  }
  useEffect(() => {
    run(async () => {
      const data = await siteService.load()
      setSource(data)
      setHistory(initial(data.project))
    })
  }, [])
  useEffect(() => {
    if (!dirty) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  return { history, setHistory, busy, message, setMessage, dirty, invalid, reload, importDraft, save, build }
}
