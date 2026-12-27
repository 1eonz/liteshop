/** 在浏览器内预览本店标准行，用户明确确认日期和完整性后才提交解析过的字段。 */
import { useRef, useState } from 'react'
import type { StatementResponse } from '@liteshop/shared-types'
import Dialog from '../../../components/Dialog'
import FormActions from '../../../components/FormActions'
import Notice from '../../../components/Notice'
import Pagination from '../../../components/Pagination'
import Table from '../../../components/Table'
import useDebounceAction from '../../../hooks/useDebounceAction'
import usePagination from '../../../hooks/usePagination'
import { common } from '../../../i18n/common'
import { fundService } from '../../../services/funds'
import { formatPrice } from '../../../utils/format'
import { copy, fundKindName } from '../copy'
import { HEADER, MAX_FILE_BYTES, parseStatement } from '../statement'
import type { StatementPreview } from '../statement'

/** 日期和店号仅来自已加载的页面，不能用导入文件切换。 */
interface StatementDialogProps {
  day: string
  shop: string
  onClose: () => void
  onSaved: (value: StatementResponse) => void
}

/** 不保存文件路径和文件内容，切换日期或离开即销毁。 */
export default function StatementDialog({ day, shop, onClose, onSaved }: StatementDialogProps) {
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<StatementPreview>()
  const [warning, setWarning] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [reading, setReading] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const save = useDebounceAction({ perform: fundService.compare, onSuccess: onSaved })
  const paging = usePagination()
  const start = (paging.page - 1) * paging.size
  const entries = preview && 'entries' in preview ? preview.entries : undefined

  /** 更换内容后必须重新核对，绝不能沿用上一次确认。 */
  function replace(source: string, message = '') {
    setText(source)
    setPreview(source ? parseStatement(source) : undefined)
    setWarning(message)
    setConfirmed(false)
    paging.setPage(1)
  }

  /** UTF-8 解码失败整批拦截，读取期间锁定表单避免迟到文件覆盖新粘贴。 */
  function read(selected?: File) {
    if (!selected) return replace('')
    if (!selected.size) return replace('', copy.invalid)
    if (selected.size > MAX_FILE_BYTES) return replace('', copy.tooLarge)
    setReading(true)
    replace('')
    void selected.arrayBuffer()
      .then(buffer => replace(new TextDecoder('utf-8', { fatal: true }).decode(buffer)))
      .catch(() => replace('', copy.readFailed))
      .finally(() => setReading(false))
  }

  return (
    <Dialog title={copy.upload} onClose={onClose} locked={save.pending} wide>
      <strong>{shop} · {day}</strong>
      <p>{copy.introCsv}</p>
      <form className="stack" onSubmit={event => {
        event.preventDefault()
        if (entries && confirmed && !reading) save.run({ day, entries })
      }}>
        <fieldset className="stack" disabled={save.pending || reading}>
          <label className="field">{copy.select}
            <input ref={file} type="file" accept=".csv,text/csv" onChange={event => read(event.target.files?.[0])} />
          </label>
          <p className="hint">{copy.columns}</p>
          <code className="select-all">{HEADER}</code>
          <label className="field">{copy.paste}
            <textarea autoComplete="off" spellCheck={false} value={text} onChange={event => {
              if (file.current) file.current.value = ''
              replace(event.target.value)
            }} />
          </label>
          <p className="hint">{copy.dayEmpty}</p>
          {preview && 'problem' in preview && <Notice tone="risk">
            {preview.line > 0 && <strong>{copy.row} {preview.line} · </strong>}{copy[preview.problem]}
          </Notice>}
          {entries && <>
            <h3>{copy.preview} · {common.total(entries.length)}</h3>
            {entries.length > 0 && <>
              <Table label={copy.preview}>
                <thead><tr><th>{copy.kind}</th><th>{copy.ref}</th><th>{copy.channelId}</th><th>{copy.amount}</th></tr></thead>
                <tbody>{entries.slice(start, start + paging.size).map(item => <tr key={item.kind + item.reference}>
                  <td>{fundKindName[item.kind]}</td><td>{item.reference}</td><td>{item.channelId}</td>
                  <td>{formatPrice(item.amountCents)}</td>
                </tr>)}</tbody>
              </Table>
              <Pagination paging={paging} total={entries.length} />
            </>}
            <label className="check-line">
              <input type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
              {entries.length ? copy.confirm : copy.blank}
            </label>
          </>}
        </fieldset>
        <FormActions action={save} label={copy.compare} warning={warning} blocked={!entries || !confirmed || reading} />
      </form>
    </Dialog>
  )
}
