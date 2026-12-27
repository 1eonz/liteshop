/** 只解析门店标准行，严格拒绝额外列、空行、公式和结构不完整的记录。 */
import type { StatementLine } from '@liteshop/shared-types'

export const HEADER = 'kind,reference,channelId,amountCents'
export const MAX_FILE_BYTES = 2 * 1024 * 1024

/** 错误只报告行号和原因，不在错误或日志中回显原文。 */
export type StatementPreview = { entries: StatementLine[] }
  | { problem: 'invalid' | 'duplicate' | 'tooLarge', line: number }

/** 允许 UTF-8 BOM、可选表头和常用换行。空账必须明确提供表头，完全空白不能送审。 */
export function parseStatement(source: string): StatementPreview {
  if (new TextEncoder().encode(source).length > MAX_FILE_BYTES) return { problem: 'tooLarge', line: 0 }
  const rows = source.replace(/^\uFEFF/, '').replace(/\r?\n$/, '').split(/\r?\n/)
  const offset = rows[0] === HEADER ? 1 : 0
  if (rows.length - offset > 5000) return { problem: 'tooLarge', line: 0 }
  const entries: StatementLine[] = []
  const references = new Set<string>()
  const channels = new Set<string>()

  for (const [index, row] of rows.entries()) {
    if (index < offset) continue
    const values = row.split(',')
    const [kind, reference, channelId, amount] = values
    const line = index + 1
    if (values.length !== 4 || (kind !== 'CHARGE' && kind !== 'REFUND')
      || !reference || !/^[a-zA-Z0-9_.-]{1,64}$/.test(reference)
      || !channelId || !/^[a-zA-Z0-9_.-]{1,96}$/.test(channelId)
      || !amount || !/^[1-9][0-9]{0,9}$/.test(amount) || Number(amount) > 2147483647) {
      return { problem: 'invalid', line }
    }
    if (references.has(kind + reference) || channels.has(kind + channelId)) return { problem: 'duplicate', line }
    references.add(kind + reference)
    channels.add(kind + channelId)
    entries.push({ kind, reference, channelId, amountCents: Number(amount) })
  }
  return { entries }
}
